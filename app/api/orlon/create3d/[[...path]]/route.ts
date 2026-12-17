import { webFetch } from "@/lib/orlon/legacy-web"
import { errorReference } from "@/lib/errors"
import { MODEL_DEFAULT } from "@/lib/config"
import { DEEPSEEK_1214_CHAT } from "@/lib/orlon/deepseek-1214"
import { fail, readBoundedText } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  deviceCookie,
  deviceId,
  SESSION_COOKIE,
  sessionToken,
} from "@/lib/orlon/session"

export const dynamic = "force-dynamic"
// A build streams for as long as the model takes to design it.
export const maxDuration = 300

/**
 * 3D Creator lives in Orlon's web worker: it validates every streamed part,
 * enforces the plan's 3D allowance with Orlon's API, and keeps each person's
 * saved models. This route forwards only those endpoints with the person's
 * session and device cookies; it never builds, stores or trusts model data
 * itself. Nothing here runs generated code: a model is a list of checked
 * shapes that the browser draws.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

// The worker's own request-size limits, mirrored so oversized bodies stop here.
const LIMITS: Record<string, number> = { stream: 3_000_000, PATCH: 300_000 }

function allowed(parts: string[], method: string) {
  if (parts.length === 0) return method === "GET"
  if (parts.length !== 1) return false
  if (parts[0] === "stream") return method === "POST"
  return UUID.test(parts[0]) && ["GET", "PATCH", "DELETE"].includes(method)
}

async function forward(request: Request, parts: string[]) {
  if (!allowed(parts, request.method)) return fail(404, "Not found.")
  if (request.method !== "GET") {
    const blocked = assertSameOrigin(request)
    if (blocked) return fail(403, blocked)
  }
  const token = sessionToken(request)
  if (!token)
    return fail(
      401,
      parts[0] === "stream"
        ? "Create a free account to make 3D models."
        : "Sign in to keep your models."
    )

  let body: string | undefined
  if (request.method === "POST" || request.method === "PATCH") {
    const limit = parts[0] === "stream" ? LIMITS.stream : LIMITS.PATCH
    const text = await readBoundedText(request, limit)
    if (text === null) return fail(413, "That request is too large.")
    body = text
    if (parts[0] === "stream") {
      // Already-open tabs can still submit or retry with the old picker selection.
      const build = parseBuildBody(text)
      if (build?.model === DEEPSEEK_1214_CHAT) {
        body = JSON.stringify({ ...build, model: MODEL_DEFAULT })
      }
    }
  }

  const { device, fresh } = deviceId(request)
  const streaming = parts[0] === "stream"
  const clientId = request.headers.get("x-orlon-request-id") || ""
  const requestId = streaming && UUID.test(clientId) ? clientId : null
  const logFailure = (status: number) => {
    if (!requestId || request.signal.aborted) return
    console.error(JSON.stringify({
      t: "create3d-error",
      ref: errorReference(requestId),
      status,
    }))
  }
  let reply: Response
  try {
    reply = await webFetch(
      `/api/create3d${parts.length ? `/${parts[0]}` : ""}`,
      {
        method: request.method,
        headers: {
          Accept: streaming ? "text/event-stream" : "application/json",
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          Cookie: `orlon_device=${device}; ${SESSION_COOKIE}=${encodeURIComponent(token)}`,
          "X-Orlon-Client": "web",
          "User-Agent": "Orlon-Web",
        },
        body,
        cache: "no-store",
        // Stopping on the page stops the build upstream too.
        signal: streaming
          ? request.signal
          : AbortSignal.any([request.signal, AbortSignal.timeout(20_000)]),
      }
    )
  } catch {
    logFailure(503)
    return fail(503, "3D Creator can't be reached right now. Try again.")
  }

  const headers = new Headers({
    "Content-Type": reply.headers.get("content-type") || "application/json",
    "Cache-Control": "no-store",
  })
  if (fresh) headers.append("Set-Cookie", deviceCookie(device))
  if (streaming && reply.ok) {
    if (!reply.body || !reply.headers.get("content-type")?.includes("text/event-stream")) {
      logFailure(502)
      return fail(502, "3D Creator did not return a build stream. Try again.")
    }
    headers.set("Content-Type", "text/event-stream")
    headers.set("X-Accel-Buffering", "no")
    return new Response(reply.body, { status: 200, headers })
  }
  if (streaming) logFailure(reply.status)
  return new Response(await reply.text(), { status: reply.status, headers })
}

type Ctx = { params: Promise<{ path?: string[] }> }
function parseBuildBody(text: string): { model?: unknown } | null {
  try {
    return JSON.parse(text)
  } catch {
    // Let the build service handle invalid JSON as before.
    return null
  }
}

const handle = async (request: Request, { params }: Ctx) =>
  forward(request, (await params).path ?? [])

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST }
