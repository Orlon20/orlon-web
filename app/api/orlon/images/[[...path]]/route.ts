import { hiddenImageIds, hideImage } from "@/lib/orlon/image-deletions"
import { cookieFor, relay, startImageJob, worker } from "@/lib/orlon/image-service"
import { fail, json, readBoundedText } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  deviceCookie,
  deviceId,
  sessionToken,
} from "@/lib/orlon/session"

export const dynamic = "force-dynamic"
// Making an image can take a while; stopping on the page stops it upstream.
export const maxDuration = 300

/**
 * Create image lives in Orlon's web worker: it calls Orlon's image API under
 * the plan's (or a guest's) allowance, keeps each person's pictures and adds
 * the signed proof that lets a picture be shared to the community gallery.
 * This route forwards only those endpoints, with the person's session and
 * device cookies; it never stores or alters images itself.
 */
const ID = /^[0-9a-f]{32}$/i
const FETCH_ID = /^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i
const IMAGE_MIME = /^image\/(png|jpe?g|webp|avif|gif)$/i
type Ctx = { params: Promise<{ path?: string[] }> }

function imageMimeOf(reply: Response) {
  const raw = (reply.headers.get("content-type") || "").split(";")[0].trim()
  return IMAGE_MIME.test(raw) ? raw.toLowerCase() : null
}

export async function GET(request: Request, { params }: Ctx) {
  const parts = (await params).path ?? []
  const identityDevice = deviceId(request)
  const identity = cookieFor(request, identityDevice)
  const { setCookie } = identity
  try {
    if (parts.length === 0) {
      const reply = await worker(request, "/api/images", {
        cookie: identity.cookie,
      })
      const text = await reply.text()
      let body = text
      try {
        const data = JSON.parse(text) as { items?: Array<{ id?: string }> }
        if (Array.isArray(data.items)) {
          const hidden = await hiddenImageIds(
            sessionToken(request),
            identityDevice.device
          )
          data.items = data.items.filter(
            (item) => typeof item.id !== "string" || !hidden.has(item.id)
          )
          body = JSON.stringify(data)
        }
      } catch {
        // Not the expected list: pass it through untouched.
      }
      return relay(reply, body, setCookie)
    }
    if (parts.length === 1 && FETCH_ID.test(parts[0])) {
      const encoded = encodeURIComponent(parts[0])
      let reply = await worker(request, `/api/images/${encoded}`, {
        accept: "image/*",
        cookie: identity.cookie,
      })
      let mime = imageMimeOf(reply)
      if (!reply.ok || !mime || !reply.body) {
        reply = await worker(request, `/api/images/${encoded}/image`, {
          accept: "image/*",
          cookie: identity.cookie,
        })
        mime = imageMimeOf(reply)
      }
      if (!reply.ok || !mime || !reply.body)
        return fail(404, "Image not found.")
      return new Response(reply.body, {
        headers: {
          "Content-Type": mime,
          // Private images can be deleted or hidden; don't let a browser copy
          // outlive sign-out.
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; sandbox",
        },
      })
    }
  } catch {
    return fail(503, "Create image can't be reached right now.")
  }
  return fail(404, "Not found.")
}

export async function DELETE(request: Request, { params }: Ctx) {
  const parts = (await params).path ?? []
  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)
  if (parts.length !== 1 || !ID.test(parts[0])) return fail(404, "Not found.")
  const token = sessionToken(request)
  if (!token) return fail(401, "Sign in to manage your images.")
  const { device, fresh } = deviceId(request)
  // The legacy image service has no delete endpoint. Hide the picture from
  // this account's library instead of removing the stored bytes, which keeps
  // old shared links and community copies working.
  await hideImage(token, device, parts[0])
  return json({ ok: true }, 200, fresh ? [deviceCookie(device)] : [])
}

export async function POST(request: Request, { params }: Ctx) {
  const parts = (await params).path ?? []
  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)
  const identity = cookieFor(request)
  const { setCookie } = identity

  try {
    // Make (or edit) an image. It belongs to a conversation on Orlon's side,
    // as in the original app; one is created the first time.
    if (parts.length === 0) {
      const raw = await readBoundedText(request, 6_000_000)
      if (raw === null) return fail(413, "That picture is too large.")
      let body: Record<string, unknown>
      try {
        body = JSON.parse(raw)
      } catch {
        return fail(400, "Invalid request.")
      }
      const job = await startImageJob(request, body)
      return job instanceof Response ? job : job.result
    }
    if (parts.length === 1 && parts[0] === "stop") {
      const raw = await readBoundedText(request, 1000)
      if (raw === null) return fail(400, "Invalid request.")
      const reply = await worker(request, "/api/images/stop", {
        method: "POST",
        body: raw,
        cookie: identity.cookie,
      })
      return relay(reply, await reply.text(), setCookie)
    }
    if (parts.length === 2 && ID.test(parts[0]) && parts[1] === "publish") {
      if (!sessionToken(request))
        return fail(401, "Sign in to share images to the community.")
      const reply = await worker(request, `/api/images/${parts[0]}/publish`, {
        method: "POST",
        body: "{}",
        long: true,
        cookie: identity.cookie,
      })
      return relay(reply, await reply.text(), setCookie)
    }
  } catch {
    return fail(503, "Create image can't be reached right now.")
  }
  return fail(404, "Not found.")
}
