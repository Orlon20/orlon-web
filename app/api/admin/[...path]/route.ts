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
import {
  deleteGpuRouterKey,
  GPU_ROUTER_PLATFORM_KEY_NAME,
  gpuRouterKeyView,
  readGpuRouterKeyRecord,
  saveGpuRouterKey,
} from "@/lib/admin/gpu-router-key-store"
import {
  deleteMartLLMKey,
  MARTLLM_PLATFORM_KEY_NAME,
  martllmKeyView,
  readMartLLMKeyRecord,
  saveMartLLMKey,
} from "@/lib/admin/martllm-key-store"
import { pingGpuRouter } from "@/lib/gpurouter"
import { resolveGpuRouterApiKey } from "@/lib/gpurouter-server"
import {
  approveMartLLMModel,
  dismissMartLLMModel,
  editMartLLMModel,
  readMartLLMModelState,
  removeMartLLMModel,
  setMartLLMRemovedList,
  type MartLLMApprovedModel,
} from "@/lib/admin/martllm-model-store"
import { fetchMartLLMCatalog, pingMartLLM } from "@/lib/martllm"
import { resolveMartLLMApiKey } from "@/lib/martllm-server"
import { invalidateOrlonCatalog } from "@/lib/orlon/catalog"
import { NextRequest, NextResponse } from "next/server"

export const dynamic = "force-dynamic"

const MAX_BODY = 1_000_000
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"])
const GPU_ROUTER_CHECK_MODEL = "openai/gpt-4.1-mini"
const MARTLLM_CHECK_MODEL = "google/gemini-3.1-flash-lite"

type PlatformKeyView = {
  name: string
  label: string
  use: string
  source: "dashboard" | "cloudflare" | "missing"
  lastFour: string | null
  changedAt: number | null
  unreadable: boolean
}

function parseBodyJson(body: string | undefined): Record<string, unknown> {
  if (!body) return {}
  try {
    const parsed = JSON.parse(body) as unknown
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

/**
 * GPU Router is not known to the upstream console's platform-keys list, so
 * its row (and its save/delete/check) is handled here against the local
 * encrypted store. Every other key keeps proxying upstream unchanged.
 */
async function handleGpuRouterPlatformKey(
  request: NextRequest,
  method: string,
  path: string,
  body: string | undefined
): Promise<NextResponse | null> {
  const isList = path === "/platform-keys"
  const isCheck = path === "/platform-keys/check"
  if (!isList && !isCheck) return null

  // GET /platform-keys proxies upstream and merges this key into the list
  // (see appendGpuRouterKeyToList); only writes/checks for this one key are
  // handled locally here.
  if (method === "GET") return null

  if (method === "POST" && isList) {
    const payload = parseBodyJson(body)
    if (payload.name !== GPU_ROUTER_PLATFORM_KEY_NAME) return null
    const value = typeof payload.value === "string" ? payload.value : ""
    if (!value.trim()) {
      return authJson({ error: "Paste the GPU Router key first." }, 400)
    }
    try {
      const record = await saveGpuRouterKey(value)
      return authJson(
        {
          ok: true,
          name: GPU_ROUTER_PLATFORM_KEY_NAME,
          source: "dashboard",
          lastFour: record.lastFour,
          changedAt: record.changedAt,
        },
        200
      )
    } catch (error) {
      return authJson(
        {
          error:
            error instanceof Error
              ? error.message
              : "Couldn’t save that key. Try again.",
        },
        400
      )
    }
  }

  if (method === "DELETE" && isList) {
    const name = request.nextUrl.searchParams.get("name")
    if (name !== GPU_ROUTER_PLATFORM_KEY_NAME) return null
    const existed = await deleteGpuRouterKey().catch(() => false)
    return authJson(
      { ok: true, name: GPU_ROUTER_PLATFORM_KEY_NAME, removed: existed },
      200
    )
  }

  if (method === "POST" && isCheck) {
    const payload = parseBodyJson(body)
    if (payload.name !== GPU_ROUTER_PLATFORM_KEY_NAME) return null
    const candidate = typeof payload.value === "string" ? payload.value.trim() : ""
    const key = candidate || (await resolveGpuRouterApiKey())
    if (!key) {
      return authJson(
        {
          ok: false,
          detail:
            "No GPU Router key is set. Add one here, or set GPU_ROUTER_API_KEY on the server.",
        },
        200
      )
    }
    try {
      const { text, model } = await pingGpuRouter(GPU_ROUTER_CHECK_MODEL, key)
      void text
      return authJson(
        {
          ok: true,
          detail: `This key works — GPU Router answered with ${model}.`,
        },
        200
      )
    } catch (error) {
      return authJson(
        {
          ok: false,
          detail:
            error instanceof Error
              ? error.message
              : "GPU Router didn’t answer. Check the key and try again.",
        },
        200
      )
    }
  }

  return null
}

/**
 * MartLLM is not known to the upstream console either, so its platform key
 * gets the same local handling as GPU Router (see above).
 */
async function handleMartLLMPlatformKey(
  request: NextRequest,
  method: string,
  path: string,
  body: string | undefined
): Promise<NextResponse | null> {
  const isList = path === "/platform-keys"
  const isCheck = path === "/platform-keys/check"
  if (!isList && !isCheck) return null
  if (method === "GET") return null

  if (method === "POST" && isList) {
    const payload = parseBodyJson(body)
    if (payload.name !== MARTLLM_PLATFORM_KEY_NAME) return null
    const value = typeof payload.value === "string" ? payload.value : ""
    if (!value.trim()) {
      return authJson({ error: "Paste the MartLLM key first." }, 400)
    }
    try {
      const record = await saveMartLLMKey(value)
      return authJson(
        {
          ok: true,
          name: MARTLLM_PLATFORM_KEY_NAME,
          source: "dashboard",
          lastFour: record.lastFour,
          changedAt: record.changedAt,
        },
        200
      )
    } catch (error) {
      return authJson(
        {
          error:
            error instanceof Error
              ? error.message
              : "Couldn’t save that key. Try again.",
        },
        400
      )
    }
  }

  if (method === "DELETE" && isList) {
    const name = request.nextUrl.searchParams.get("name")
    if (name !== MARTLLM_PLATFORM_KEY_NAME) return null
    const existed = await deleteMartLLMKey().catch(() => false)
    return authJson(
      { ok: true, name: MARTLLM_PLATFORM_KEY_NAME, removed: existed },
      200
    )
  }

  if (method === "POST" && isCheck) {
    const payload = parseBodyJson(body)
    if (payload.name !== MARTLLM_PLATFORM_KEY_NAME) return null
    const candidate = typeof payload.value === "string" ? payload.value.trim() : ""
    const key = candidate || (await resolveMartLLMApiKey())
    if (!key) {
      return authJson(
        {
          ok: false,
          detail:
            "No MartLLM key is set. Add one here, or set MARTLLM_API_KEY on the server.",
        },
        200
      )
    }
    try {
      const { text, model } = await pingMartLLM(MARTLLM_CHECK_MODEL, key)
      void text
      return authJson(
        {
          ok: true,
          detail: `This key works — MartLLM answered with ${model}.`,
        },
        200
      )
    } catch (error) {
      return authJson(
        {
          ok: false,
          detail:
            error instanceof Error
              ? error.message
              : "MartLLM didn’t answer. Check the key and try again.",
        },
        200
      )
    }
  }

  return null
}

const MARTLLM_TIERS = new Set(["free", "go", "plus", "pro"])

/**
 * MartLLM models are curated manually in Admin → Models. The upstream
 * console does not know `martllm:` ids, so approve/dismiss/edit for those
 * ids are handled locally against the MartLLM model store; everything else
 * keeps proxying upstream unchanged.
 */
async function handleMartLLMModelAction(
  method: string,
  path: string,
  body: string | undefined
): Promise<NextResponse | null> {
  if (method !== "POST") return null
  if (
    path !== "/models/approve" &&
    path !== "/models/dismiss" &&
    path !== "/models/edit" &&
    path !== "/models/tier" &&
    path !== "/models/remove"
  ) {
    return null
  }
  const payload = parseBodyJson(body)
  const id = typeof payload.id === "string" ? payload.id.trim() : ""
  if (!id.startsWith("martllm:")) return null

  try {
    if (path === "/models/dismiss") {
      await dismissMartLLMModel(id)
      invalidateOrlonCatalog()
      return authJson({ ok: true, id }, 200)
    }

    if (path === "/models/tier") {
      const tier =
        typeof payload.tier === "string" && MARTLLM_TIERS.has(payload.tier)
          ? payload.tier
          : null
      if (!tier) {
        return authJson({ error: "Pick Free, Go, Plus or Pro." }, 400)
      }
      await editMartLLMModel(id, { tier })
      invalidateOrlonCatalog()
      return authJson({ ok: true, id, tier }, 200)
    }

    if (path === "/models/remove") {
      await removeMartLLMModel(id)
      invalidateOrlonCatalog()
      return authJson({ ok: true, id }, 200)
    }

    if (path === "/models/edit") {
      const patch: Partial<MartLLMApprovedModel> = {}
      if (typeof payload.name === "string" && payload.name.trim()) {
        patch.name = payload.name.trim()
      }
      if (typeof payload.description === "string") {
        patch.description = payload.description.trim() || undefined
      }
      if (typeof payload.vision === "boolean") patch.vision = payload.vision
      if (typeof payload.reasoning === "boolean") {
        patch.reasoning = payload.reasoning
      }
      const input = Number(payload.in)
      const output = Number(payload.out)
      if (Number.isFinite(input))
        patch.inputUsd = Math.max(0, input) * 1_000_000
      if (Number.isFinite(output))
        patch.outputUsd = Math.max(0, output) * 1_000_000
      await editMartLLMModel(id, patch)
      invalidateOrlonCatalog()
      return authJson({ ok: true, id }, 200)
    }

    // /models/approve — { id, tier, unlimited }
    const catalogId = id.slice("martllm:".length)
    const entries = await fetchMartLLMCatalog(
      await resolveMartLLMApiKey().catch(() => undefined)
    ).catch(() => [])
    const found = entries.find((e) => e.catalogId === catalogId)
    const tier =
      typeof payload.tier === "string" && MARTLLM_TIERS.has(payload.tier)
        ? payload.tier
        : "free"
    await approveMartLLMModel({
      id,
      catalogId,
      name: found?.name ?? catalogId.split("/").pop() ?? catalogId,
      tier,
      unlimited: payload.unlimited === true,
      vision: found?.vision ?? false,
      reasoning: found?.reasoning ?? false,
      tools: found?.tools ?? true,
      context: found?.context,
      inputUsd: found?.inputUsd,
      outputUsd: found?.outputUsd,
    })
    invalidateOrlonCatalog()
    return authJson({ ok: true, id, tier }, 200)
  } catch (error) {
    return authJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "Couldn’t save that model. Try again.",
      },
      400
    )
  }
}

/**
 * Merges live MartLLM catalog entries (minus approved/dismissed ids) into
 * the upstream pending list, so the owner approves them manually in
 * Admin → Models instead of the whole catalog landing in chat.
 */
async function mergeMartLLMPendingIntoNewModels(
  text: string
): Promise<string> {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>
    const models = Array.isArray(parsed.models)
      ? (parsed.models as Array<Record<string, unknown>>)
      : []
    const known = new Set(
      models
        .map((m) => (typeof m?.id === "string" ? m.id : ""))
        .filter(Boolean)
    )
    const state = await readMartLLMModelState()
    const hidden = new Set([
      ...state.dismissed,
      ...state.approved.map((m) => m.id),
    ])
    const entries = await fetchMartLLMCatalog(
      await resolveMartLLMApiKey().catch(() => undefined)
    ).catch(() => [])
    const extra = entries
      .map((e) => `martllm:${e.catalogId}`)
      .filter((id) => !known.has(id) && !hidden.has(id))
    if (extra.length === 0) return text
    const byId = new Map(entries.map((e) => [`martllm:${e.catalogId}`, e]))
    const pending = extra.map((id) => {
      const e = byId.get(id)!
      return {
        id,
        name: e.name,
        provider: "MartLLM",
        vision: e.vision,
        reasoning: e.reasoning,
        created: e.created,
        context: e.context,
        in: e.inputUsd !== undefined ? e.inputUsd / 1_000_000 : undefined,
        out: e.outputUsd !== undefined ? e.outputUsd / 1_000_000 : undefined,
      }
    })
    parsed.models = [...models, ...pending]
    return JSON.stringify(parsed)
  } catch {
    return text
  }
}

/** Which API serves a model, for pills in the admin menu + model adder. */
function sourceApiOfAdmin(id: string, provider?: string): string {
  if (id.startsWith("martllm:")) return "via MartLLM"
  if (id.startsWith("gpurouter:")) return "via GPU Router"
  return provider || id.split("/")[0] || "Direct"
}

function approvedMartLLMAdminModel(
  m: MartLLMApprovedModel,
  live?: { inputUsd?: number; outputUsd?: number; context?: number }
) {
  const inputUsd = live?.inputUsd ?? m.inputUsd
  const outputUsd = live?.outputUsd ?? m.outputUsd
  return {
    id: m.id,
    name: m.name,
    provider: "MartLLM",
    sourceApi: "via MartLLM",
    description: m.description,
    vision: m.vision,
    reasoning: m.reasoning,
    unlimited: m.unlimited,
    defaultTier: m.tier,
    context: live?.context ?? m.context,
    in: inputUsd !== undefined ? inputUsd / 1_000_000 : undefined,
    out: outputUsd !== undefined ? outputUsd / 1_000_000 : undefined,
    inputUsd,
    outputUsd,
    added: true,
  }
}

async function appendGpuRouterKeyToList(
  text: string
): Promise<{ text: string; appended: boolean }> {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>
    const keys = Array.isArray(parsed.keys)
      ? (parsed.keys as PlatformKeyView[])
      : []
    if (keys.some((k) => k?.name === GPU_ROUTER_PLATFORM_KEY_NAME)) {
      return { text, appended: false }
    }
    const record = await readGpuRouterKeyRecord().catch(() => null)
    const view = await gpuRouterKeyView(record)
    parsed.keys = [...keys, view]
    return { text: JSON.stringify(parsed), appended: true }
  } catch {
    return { text, appended: false }
  }
}

async function appendMartLLMKeyToList(
  text: string
): Promise<{ text: string; appended: boolean }> {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>
    const keys = Array.isArray(parsed.keys)
      ? (parsed.keys as PlatformKeyView[])
      : []
    if (keys.some((k) => k?.name === MARTLLM_PLATFORM_KEY_NAME)) {
      return { text, appended: false }
    }
    const record = await readMartLLMKeyRecord().catch(() => null)
    const view = await martllmKeyView(record)
    parsed.keys = [...keys, view]
    return { text: JSON.stringify(parsed), appended: true }
  } catch {
    return { text, appended: false }
  }
}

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

  // GPU Router and MartLLM platform keys are stored locally (the upstream
  // console does not know these providers). Their check/save/delete never
  // leave this server; the audit trail below still records the write.
  const localHandlers = [
    { run: handleGpuRouterPlatformKey, label: "gpu-router-platform-key" },
    { run: handleMartLLMPlatformKey, label: "martllm-platform-key" },
    {
      run: (_req: NextRequest, m: string, p: string, b: string | undefined) =>
        handleMartLLMModelAction(m, p, b),
      label: "martllm-model",
    },
  ]
  for (const handler of localHandlers) {
    const local = await handler.run(request, method, path, body)
    if (local) {
      if (method !== "GET") {
        await appendAudit({
          actorId: String(gate.user.created),
          actorUsername: gate.user.username,
          action: "api.write.finished",
          target: path,
          detail: {
            method,
            status: local.status,
            local: handler.label,
          },
        }).catch(() => undefined)
      }
      return local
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
    if (method === "GET" && path === "/platform-keys") {
      const [gpuRecord, martRecord] = await Promise.all([
        readGpuRouterKeyRecord().catch(() => null),
        readMartLLMKeyRecord().catch(() => null),
      ])
      const [gpuView, martView] = await Promise.all([
        gpuRouterKeyView(gpuRecord),
        martllmKeyView(martRecord),
      ])
      return authJson(
        { keys: [gpuView, martView], refreshSeconds: 30, degraded: true },
        200
      )
    }
    return authJson(
      { error: "The admin API can’t be reached right now. Try again." },
      503
    )
  }

  let text = await upstream.text()

  if (upstream.ok && method === "GET" && path === "/platform-keys") {
    text = (await appendGpuRouterKeyToList(text)).text
    text = (await appendMartLLMKeyToList(text)).text
  }

  if (upstream.ok && method === "GET" && path === "/models/new") {
    text = await mergeMartLLMPendingIntoNewModels(text)
  }

  if (upstream.ok) {
    if (method === "GET" && path === "/config") {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>
        const [store, martState] = await Promise.all([
          readUnlimitedModels(),
          readMartLLMModelState(),
        ])
        const cfg =
          parsed.config && typeof parsed.config === "object"
            ? (parsed.config as Record<string, unknown>)
            : {}
        const existing = Array.isArray(cfg.unlimited)
          ? (cfg.unlimited as unknown[]).filter((x): x is string => typeof x === "string")
          : []
        const merged = [...new Set([...existing, ...store.chat])]
        const removedExisting = Array.isArray(cfg.removed)
          ? (cfg.removed as unknown[]).filter((x): x is string => typeof x === "string")
          : []
        parsed.config = {
          ...cfg,
          unlimited: merged,
          removed: [...new Set([...removedExisting, ...martState.removed])],
        }
        const liveModels = Array.isArray(parsed.models)
          ? (parsed.models as Array<Record<string, unknown>>)
          : []
        const knownIds = new Set(
          liveModels
            .map((m) => (typeof m?.id === "string" ? m.id : ""))
            .filter(Boolean)
        )
        const needsMartCatalog =
          martState.approved.length > 0 ||
          liveModels.some(
            (m) => typeof m?.id === "string" && m.id.startsWith("martllm:")
          )
        const liveCatalog = needsMartCatalog
          ? await fetchMartLLMCatalog(undefined, { force: true }).catch(() => [])
          : []
        const liveById = new Map(liveCatalog.map((e) => [e.catalogId, e]))
        // Stamp source pills + live prices on every row.
        const stampedModels = liveModels.map((m) => {
          const id = typeof m?.id === "string" ? m.id : ""
          const provider =
            typeof m?.provider === "string" ? m.provider : undefined
          const out: Record<string, unknown> = {
            ...m,
            sourceApi:
              typeof m?.sourceApi === "string"
                ? m.sourceApi
                : sourceApiOfAdmin(id, provider),
          }
          if (id.startsWith("martllm:")) {
            const live = liveById.get(id.slice("martllm:".length))
            if (live) {
              if (live.inputUsd !== undefined) {
                out.in = live.inputUsd / 1_000_000
                out.inputUsd = live.inputUsd
              }
              if (live.outputUsd !== undefined) {
                out.out = live.outputUsd / 1_000_000
                out.outputUsd = live.outputUsd
              }
              if (typeof m.context !== "number" && live.context)
                out.context = live.context
            }
          }
          return out
        })
        const remappedIds = new Set(
          stampedModels
            .map((m) => (typeof m?.id === "string" ? m.id : ""))
            .filter(Boolean)
        )
        const extra = martState.approved
          .filter((m) => !remappedIds.has(m.id) && !knownIds.has(m.id))
          .map((m) => approvedMartLLMAdminModel(m, liveById.get(m.catalogId)))
        parsed.models = extra.length > 0 ? [...stampedModels, ...extra] : stampedModels
        text = JSON.stringify(parsed)
      } catch {
        /* keep original upstream response */
      }
    } else if (method === "GET" && path === "/code/models") {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>
        const rawModels = Array.isArray(parsed.models)
          ? (parsed.models as Array<Record<string, unknown>>)
          : []
        const [store, martState] = await Promise.all([
          readUnlimitedModels().catch(() => ({
            chat: [] as string[],
            code: [] as string[],
            codeWeights: {} as Record<string, number>,
          })),
          readMartLLMModelState().catch(() => ({
            approved: [] as MartLLMApprovedModel[],
            dismissed: [] as string[],
            removed: [] as string[],
          })),
        ])
        const needsMartCatalog =
          martState.approved.length > 0 ||
          rawModels.some(
            (m) => typeof m?.id === "string" && m.id.startsWith("martllm:")
          )
        const liveCatalog = needsMartCatalog
          ? await fetchMartLLMCatalog(undefined, { force: true }).catch(() => [])
          : []
        const codeSet = new Set(store.code)
        const storeWeights = store.codeWeights ?? {}
        const mergedWeights: Record<string, number> = {
          ...(parsed.codeWeights && typeof parsed.codeWeights === "object"
            ? (parsed.codeWeights as Record<string, number>)
            : {}),
          ...storeWeights,
        }
        const liveById = new Map(liveCatalog.map((e) => [e.catalogId, e]))
        if (Array.isArray(parsed.models)) {
          parsed.models = parsed.models.map((m) => {
            if (!m || typeof m !== "object") return m
            const entry = m as Record<string, unknown>
            const id = typeof entry.id === "string" ? entry.id : ""
            const w =
              (id ? storeWeights[id] : undefined) ??
              normalizeUsageWeight(entry.usageWeight) ??
              1
            const provider =
              typeof entry.provider === "string" ? entry.provider : undefined
            const out: Record<string, unknown> = {
              ...entry,
              unlimited: entry.unlimited === true || codeSet.has(id),
              usageWeight: w,
              sourceApi:
                typeof entry.sourceApi === "string"
                  ? entry.sourceApi
                  : sourceApiOfAdmin(id, provider),
              ...(provider ? {} : { provider: id.split("/")[0] || undefined }),
            }
            // Live price overlay: MartLLM list prices win over any stored copy.
            if (id.startsWith("martllm:")) {
              const live = liveById.get(id.slice("martllm:".length))
              if (live) {
                if (live.inputUsd !== undefined) {
                  out.in = live.inputUsd / 1_000_000
                  out.inputUsd = live.inputUsd
                }
                if (live.outputUsd !== undefined) {
                  out.out = live.outputUsd / 1_000_000
                  out.outputUsd = live.outputUsd
                }
                if (typeof entry.context !== "number" && live.context)
                  out.context = live.context
              }
            }
            return out
          })
          // Append approved MartLLM models upstream does not list yet.
          const knownIds = new Set(
            (parsed.models as Array<{ id?: unknown }>)
              .map((m) => (typeof m?.id === "string" ? m.id : ""))
              .filter(Boolean)
          )
          const removed = new Set(martState.removed)
          const extra = martState.approved
            .filter((m) => !knownIds.has(m.id) && !removed.has(m.id))
            .map((m) => {
              const live = liveById.get(m.catalogId)
              const base = approvedMartLLMAdminModel(m, live)
              return {
                ...base,
                tier: m.tier,
                eligible: true,
                enabled: true,
                usageWeight: storeWeights[m.id] ?? 1,
                unlimited: base.unlimited || codeSet.has(m.id),
              }
            })
          if (extra.length > 0)
            parsed.models = [...(parsed.models as unknown[]), ...extra]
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
        }
        if (path === "/config" && Array.isArray(payload.removed)) {
          await setMartLLMRemovedList(
            payload.removed.filter((x): x is string => typeof x === "string")
          )
        }
        if (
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
        path === "/controls" ||
        path === "/caches/clear" ||
        path === "/models/approve" ||
        path === "/models/dismiss" ||
        path === "/models/tier" ||
        path === "/models/edit" ||
        path === "/models/remove" ||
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
