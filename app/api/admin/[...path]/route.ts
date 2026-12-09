import { canUseAdminApi } from "@/lib/admin/access"
import { authJson, gateFailure } from "@/lib/admin/auth-response"
import { getAdminGate } from "@/lib/admin/identity"
import { adminPath } from "@/lib/admin/paths"
import { sameOrigin } from "@/lib/admin/request"
import { ADMIN_API_ORIGIN, ownerApiKey } from "@/lib/admin/server"
import { apiFetch } from "@/lib/orlon/api-client"
import { isRecentAdminAuth } from "@/lib/admin/session-store"
import { appendAudit } from "@/lib/admin/store"
import {
  MAX_USAGE_WEIGHT,
  MIN_USAGE_WEIGHT,
  normalizeUsageWeight,
  readUnlimitedModels,
  setChatUnlimitedList,
  setChatUnlimitedModel,
  setCodeModelWeight,
  setCodeUnlimitedModel,
} from "@/lib/admin/unlimited-store"
import { invalidateOrlonCatalog } from "@/lib/orlon/catalog"
import { NextRequest, NextResponse } from "next/server"

export const dynamic = "force-dynamic"

const MAX_BODY = 1_000_000
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"])

async function forward(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> }
) {
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return authJson(failure.body, failure.status)
  if (gate.state !== "ok" || !gate.user) {
    return authJson({ error: "Sign in again." }, 401)
  }

  const method = request.method.toUpperCase()
  if (!METHODS.has(method)) {
    return authJson({ error: "Method not allowed." }, 405)
  }
  if (method !== "GET" && !sameOrigin(request)) {
    return authJson({ error: "Open the admin console to continue." }, 403)
  }

  const segments = (await context.params).path ?? []
  const path = adminPath(segments)
  if (!path) {
    return authJson({ error: "Not found." }, 404)
  }

  if (!canUseAdminApi(gate, method, path)) {
    return authJson(
      { error: "You don’t have access to that part of the console." },
      403
    )
  }

  // Writes are the operations that can suspend people, change pricing or
  // pause the platform. A session older than ten minutes confirms TOTP again.
  if (method !== "GET" && !isRecentAdminAuth(gate.session)) {
    return authJson(
      {
        error: "Confirm your authenticator code to continue.",
        code: "reauth_required",
      },
      403
    )
  }

  let body: string | undefined
  let auditExtra: Record<string, unknown> | undefined
  if (method !== "GET" && method !== "DELETE") {
    body = await request.text()
    if (body.length > MAX_BODY) {
      return authJson({ error: "That request is too large." }, 413)
    }
    if (path === "/code/models" && body) {
      try {
        const parsed = JSON.parse(body) as Record<string, unknown>
        if (parsed.usageWeight !== undefined) {
          const w = normalizeUsageWeight(parsed.usageWeight)
          if (w === null) {
            return authJson(
              {
                error: `Usage weight must be between ${MIN_USAGE_WEIGHT}x and ${MAX_USAGE_WEIGHT}x.`,
              },
              400
            )
          }
          parsed.usageWeight = w
          body = JSON.stringify(parsed)
        }
        auditExtra = {
          ...(typeof parsed.id === "string" ? { modelId: parsed.id } : {}),
          ...(typeof parsed.tier === "string" ? { tier: parsed.tier } : {}),
          ...(typeof parsed.unlimited === "boolean"
            ? { unlimited: parsed.unlimited }
            : {}),
          ...(parsed.usageWeight !== undefined
            ? { usageWeight: parsed.usageWeight }
            : {}),
        }
      } catch {
        /* let upstream handle malformed JSON */
      }
    }
  }

  let serverKey: string
  try {
    serverKey = ownerApiKey()
  } catch (error) {
    return authJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "The owner API is not configured.",
      },
      503
    )
  }

  if (method !== "GET") {
    try {
      await appendAudit({
        actorId: String(gate.user.created),
        actorUsername: gate.user.username,
        action: "api.write.started",
        target: path,
        detail: { method },
      })
    } catch {
      return authJson(
        { error: "The security log is unavailable. Try again shortly." },
        503
      )
    }
  }

  let upstream: Response
  try {
    const reqInit: RequestInit = {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${serverKey}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    }
    const targetPath = `/v1/console${path}${request.nextUrl.search}`
    upstream = process.env.ORLON_ADMIN_API_ORIGIN
      ? await fetch(`${ADMIN_API_ORIGIN}${targetPath}`, reqInit)
      : await apiFetch(targetPath, reqInit)
  } catch {
    await appendAudit({
      actorId: String(gate.user.created),
      actorUsername: gate.user.username,
      action: "api.write.failed",
      target: path,
      detail: { method, reason: "unreachable" },
    }).catch(() => undefined)
    return authJson(
      { error: "The admin API can’t be reached right now. Try again." },
      503
    )
  }

  let text = await upstream.text()

  if (upstream.ok) {
    if (method === "GET" && path === "/config") {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>
        const store = await readUnlimitedModels()
        const cfg =
          parsed.config && typeof parsed.config === "object"
            ? (parsed.config as Record<string, unknown>)
            : {}
        const existing = Array.isArray(cfg.unlimited)
          ? (cfg.unlimited as unknown[]).filter((x): x is string => typeof x === "string")
          : []
        const merged = [...new Set([...existing, ...store.chat])]
        parsed.config = { ...cfg, unlimited: merged }
        text = JSON.stringify(parsed)
      } catch {
        /* keep original upstream response */
      }
    } else if (method === "GET" && path === "/code/models") {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>
        const store = await readUnlimitedModels()
        const codeSet = new Set(store.code)
        const storeWeights = store.codeWeights ?? {}
        const mergedWeights: Record<string, number> = {
          ...(parsed.codeWeights && typeof parsed.codeWeights === "object"
            ? (parsed.codeWeights as Record<string, number>)
            : {}),
          ...storeWeights,
        }
        if (Array.isArray(parsed.models)) {
          parsed.models = parsed.models.map((m) => {
            if (!m || typeof m !== "object") return m
            const entry = m as Record<string, unknown>
            const id = typeof entry.id === "string" ? entry.id : ""
            const w =
              (id ? storeWeights[id] : undefined) ??
              normalizeUsageWeight(entry.usageWeight) ??
              1
            return {
              ...entry,
              unlimited: entry.unlimited === true || codeSet.has(id),
              usageWeight: w,
            }
          })
          parsed.codeWeights = mergedWeights
          text = JSON.stringify(parsed)
        }
      } catch {
        /* keep original upstream response */
      }
    } else if (method !== "GET" && body) {
      try {
        const payload = JSON.parse(body) as Record<string, unknown>
        if (path === "/config" && Array.isArray(payload.unlimited)) {
          await setChatUnlimitedList(
            payload.unlimited.filter((x): x is string => typeof x === "string")
          )
        } else if (
          path === "/models/approve" &&
          typeof payload.id === "string" &&
          typeof payload.unlimited === "boolean"
        ) {
          await setChatUnlimitedModel(payload.id, payload.unlimited)
        } else if (path === "/code/models" && typeof payload.id === "string") {
          if (typeof payload.unlimited === "boolean") {
            await setCodeUnlimitedModel(payload.id, payload.unlimited)
          }
          if (payload.usageWeight !== undefined) {
            const w = normalizeUsageWeight(payload.usageWeight)
            if (w !== null) await setCodeModelWeight(payload.id, w)
          }
        }
      } catch {
        /* ignore non-JSON bodies */
      }
    }
  }

  const response = new NextResponse(text, {
    status: upstream.status,
    headers: {
      "Content-Type":
        upstream.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  })

  if (method !== "GET") {
    if (
      upstream.ok &&
      (path === "/config" ||
        path === "/models/approve" ||
        path === "/models/dismiss" ||
        path === "/code/models")
    ) {
      invalidateOrlonCatalog()
    }
    await appendAudit({
      actorId: String(gate.user.created),
      actorUsername: gate.user.username,
      action: "api.write.finished",
      target: path,
      detail: { method, status: upstream.status, ...(auditExtra ?? {}) },
    }).catch(() => undefined)
  }

  return response
}

type Context = { params: Promise<{ path?: string[] }> }
const handle = (request: NextRequest, context: Context) =>
  forward(request, context)

export {
  handle as DELETE,
  handle as GET,
  handle as PATCH,
  handle as POST,
  handle as PUT,
}
