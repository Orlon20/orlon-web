import { hiddenImageIds, hideImage } from "@/lib/orlon/image-deletions"
import { generateFallbackImage } from "@/lib/orlon/image-fallback"
import { webFetch } from "@/lib/orlon/legacy-web"
import { fail, json, readBoundedText } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  deviceCookie,
  deviceId,
  SESSION_COOKIE,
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
const ID = /^[0-9a-f]{32}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

function cookieFor(request: Request) {
  const { device, fresh } = deviceId(request)
  const token = sessionToken(request)
  return {
    cookie: [
      `orlon_device=${device}`,
      token ? `${SESSION_COOKIE}=${token}` : "",
    ]
      .filter(Boolean)
      .join("; "),
    setCookie: fresh ? deviceCookie(device) : null,
  }
}

async function worker(
  request: Request,
  path: string,
  init: {
    method?: string
    body?: string
    accept?: string
    long?: boolean
    /** One device for every hop of this page request, not a fresh one each time. */
    cookie?: string
  } = {}
) {
  const cookie = init.cookie ?? cookieFor(request).cookie
  return webFetch(path, {
    method: init.method || "GET",
    headers: {
      Accept: init.accept || "application/json",
      ...(init.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
      Cookie: cookie,
      "X-Orlon-Client": "web",
      "User-Agent": "Orlon-Web",
    },
    body: init.body,
    cache: "no-store",
    signal: init.long
      ? request.signal
      : AbortSignal.any([request.signal, AbortSignal.timeout(20_000)]),
  })
}

function relay(
  reply: Response,
  text: string,
  setCookie: string | null,
  extra?: Record<string, unknown>
) {
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  })
  if (setCookie) headers.append("Set-Cookie", setCookie)
  let body = text
  if (extra && reply.ok) {
    try {
      body = JSON.stringify({ ...JSON.parse(text), ...extra })
    } catch {
      /* not JSON: pass through */
    }
  }
  return new Response(body, { status: reply.status, headers })
}

type Ctx = { params: Promise<{ path?: string[] }> }

export async function GET(request: Request, { params }: Ctx) {
  const parts = (await params).path ?? []
  const identity = cookieFor(request)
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
            deviceId(request).device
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
    if (parts.length === 1 && ID.test(parts[0])) {
      const reply = await worker(request, `/api/images/${parts[0]}`, {
        accept: "image/*",
        cookie: identity.cookie,
      })
      const type = reply.headers.get("content-type") || ""
      if (!reply.ok || !/^image\/(png|jpeg|webp)$/.test(type) || !reply.body)
        return fail(404, "Image not found.")
      return new Response(reply.body, {
        headers: {
          "Content-Type": type,
          "Cache-Control": "private, max-age=3600",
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
      let conversation =
        typeof body.conversation_id === "string" &&
        UUID.test(body.conversation_id)
          ? body.conversation_id
          : null
      if (!conversation) {
        const made = await worker(request, "/api/conversations", {
          method: "POST",
          body: "{}",
          cookie: identity.cookie,
        })
        const data = await made.json().catch(() => null)
        if (!made.ok || typeof data?.id !== "string")
          return relay(
            made,
            JSON.stringify(data ?? { error: "Couldn't start." }),
            setCookie
          )
        conversation = data.id
      }
      const reply = await worker(request, "/api/images", {
        method: "POST",
        long: true,
        cookie: identity.cookie,
        body: JSON.stringify({
          conversation_id: conversation,
          job:
            typeof body.job === "string" && UUID.test(body.job)
              ? body.job
              : undefined,
          prompt: body.prompt,
          ...(typeof body.image === "string" ? { image: body.image } : {}),
          ...(typeof body.reference_id === "string" &&
          ID.test(body.reference_id)
            ? { reference_id: body.reference_id }
            : {}),
        }),
      })
      const text = await reply.text()
      if (!reply.ok) {
        const editing = Boolean(
          body.image || body.image_512 || body.reference_id
        )
        const small =
          typeof body.image_512 === "string"
            ? body.image_512
            : typeof body.image === "string"
              ? body.image
              : null
        const capacity =
          /image_capacity|temporarily at capacity|capacity/i.test(text)
        if (
          capacity &&
          sessionToken(request) &&
          typeof body.prompt === "string" &&
          body.prompt.trim() &&
          (!editing || small)
        ) {
          const fallback = await generateFallbackImage({
            prompt: editing
              ? `Edit the reference image: ${body.prompt.trim()}`
              : body.prompt.trim(),
            image: small,
          }).catch(() => null)
          if (fallback) {
            const headers = new Headers({
              "Content-Type": "application/json",
              "Cache-Control": "no-store",
            })
            if (setCookie) headers.append("Set-Cookie", setCookie)
            return new Response(
              JSON.stringify({ ...fallback, conversation_id: conversation }),
              { status: 200, headers }
            )
          }
        }
      }
      return relay(reply, text, setCookie, {
        conversation_id: conversation,
      })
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
