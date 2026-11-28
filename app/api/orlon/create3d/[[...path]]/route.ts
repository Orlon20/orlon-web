import { webFetch } from "@/lib/orlon/legacy-web"
import { fail } from "@/lib/orlon/route-utils"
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
 * Create 3D lives in Orlon's web worker: it validates every streamed part,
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
    body = await request.text()
    const limit = parts[0] === "stream" ? LIMITS.stream : LIMITS.PATCH
    if (body.length > limit) return fail(413, "That request is too large.")
  }

  const { device, fresh } = deviceId(request)
  const streaming = parts[0] === "stream"
  let reply: Response
  try {
    reply = await webFetch(
      `/api/create3d${parts.length ? `/${parts[0]}` : ""}`,
      {
        method: request.method,
        headers: {
          Accept: streaming ? "text/event-stream" : "application/json",
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          Cookie: `orlon_device=${device}; ${SESSION_COOKIE}=${token}`,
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
    return fail(503, "Create 3D can't be reached right now. Try again.")
  }

  const headers = new Headers({
    "Content-Type": reply.headers.get("content-type") || "application/json",
    "Cache-Control": "no-store",
  })
  if (fresh) headers.append("Set-Cookie", deviceCookie(device))
  if (streaming && reply.ok) {
    headers.set("Content-Type", "text/event-stream")
    headers.set("X-Accel-Buffering", "no")
    return new Response(reply.body, { status: 200, headers })
  }
  return new Response(await reply.text(), { status: reply.status, headers })
}

type Ctx = { params: Promise<{ path?: string[] }> }
const handle = async (request: Request, { params }: Ctx) =>
  forward(request, (await params).path ?? [])

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST }
