import { apiFetch } from "@/lib/orlon/api-client"
import { galleryThumb } from "@/lib/orlon/gallery-thumb"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  deviceCookie,
  deviceId,
  getSession,
  orlonHeaders,
} from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

/**
 * Orlon's community gallery. Reads are public and forwarded with the
 * person's session when there is one (so "hearted" is theirs); the only
 * write offered here is a heart, which needs a signed-in session and a
 * same-origin request. Everything else (publishing, moderation, limits)
 * stays with Orlon's API.
 */
const ID = /^[a-f0-9]{32}$/
const CREATOR = /^[a-z0-9][a-z0-9_.]{2,23}$/
const CURSOR = /^[A-Za-z0-9_.:-]{1,120}$/

function upstreamPath(
  parts: string[]
): { path: string; binary: boolean } | null {
  if (parts.length === 0) return { path: "/v1/gallery", binary: false }
  if (parts.length === 1 && parts[0] === "spotlight")
    return { path: "/v1/gallery/spotlight", binary: false }
  if (
    parts.length === 2 &&
    ID.test(parts[0]) &&
    /^(image|thumb)$/.test(parts[1])
  )
    return { path: `/v1/gallery/${parts[0]}/${parts[1]}`, binary: true }
  if (parts.length === 2 && parts[0] === "creator" && CREATOR.test(parts[1]))
    return { path: `/v1/gallery/creator/${parts[1]}`, binary: false }
  return null
}

type Ctx = { params: Promise<{ path?: string[] }> }

export async function GET(request: Request, { params }: Ctx) {
  const parts = (await params).path ?? []
  const target = upstreamPath(parts)
  if (!target) return fail(404, "Not found.")

  const query = new URLSearchParams()
  const incoming = new URL(request.url).searchParams
  const sort = incoming.get("sort")
  const cursor = incoming.get("cursor")
  if (sort && ["latest", "popular"].includes(sort)) query.set("sort", sort)
  if (cursor && CURSOR.test(cursor)) query.set("cursor", cursor)

  const session = target.binary ? null : await getSession(request)
  const token = session?.state === "signedIn" ? session.token : null
  const { device, fresh } = deviceId(request)
  const cookies = fresh ? [deviceCookie(device)] : []

  let reply: Response
  try {
    const load = () =>
      apiFetch(`${target.path}${query.size ? `?${query}` : ""}`, {
        headers: target.binary
          ? { ...orlonHeaders(device, token), Accept: "image/*" }
          : orlonHeaders(device, token),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      })
    reply =
      target.binary && parts[1] === "thumb"
        ? await galleryThumb(parts[0], load)
        : await load()
  } catch {
    return fail(503, "The gallery couldn't load. Try again.", cookies)
  }

  if (target.binary) {
    if (!reply.ok || !reply.body)
      return fail(reply.status || 502, "Image unavailable.")
    const type = reply.headers.get("content-type") || ""
    if (!/^image\/(png|jpeg|webp)$/.test(type))
      return fail(502, "Image unavailable.")
    // Gallery images never change once published; removal returns 404.
    // Keep the stale window short so a removed image stops showing quickly.
    return new Response(reply.body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
        "X-Content-Type-Options": "nosniff",
      },
    })
  }

  const data = await reply.json().catch(() => null)
  if (!reply.ok || !data || typeof data !== "object") {
    const error =
      data && typeof data.error === "string"
        ? data.error
        : "The gallery couldn't load. Try again."
    return fail(reply.status >= 400 ? reply.status : 502, error, cookies)
  }
  return json(data, 200, cookies)
}

export async function POST(request: Request, { params }: Ctx) {
  const parts = (await params).path ?? []
  if (parts.length !== 1 || parts[0] !== "heart") return fail(404, "Not found.")
  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)
  const session = await getSession(request)
  if (session.state !== "signedIn") return fail(401, "Sign in to heart images.")
  const body = await readBody(request, 256)
  const id = body?.id
  const hearted = body?.hearted
  if (typeof id !== "string" || !ID.test(id) || typeof hearted !== "boolean")
    return fail(400, "Invalid heart.")

  const { device, fresh } = deviceId(request)
  const cookies = fresh ? [deviceCookie(device)] : []
  try {
    const reply = await apiFetch("/v1/gallery/heart", {
      method: "POST",
      headers: {
        ...orlonHeaders(device, session.token),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ id, hearted }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
    const data = await reply.json().catch(() => ({}))
    if (!reply.ok)
      return fail(
        reply.status,
        typeof data?.error === "string" ? data.error : "Couldn't save that.",
        cookies
      )
    return json(
      { hearts: Number(data.hearts) || 0, hearted: data.hearted === true },
      200,
      cookies
    )
  } catch {
    return fail(503, "Couldn't save that. Try again.", cookies)
  }
}
