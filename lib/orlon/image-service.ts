import { generateFallbackImage } from "./image-fallback"
import { webFetch } from "./legacy-web"
import { fail } from "./route-utils"
import { assertSameOrigin, deviceCookie, deviceId, SESSION_COOKIE, sessionToken } from "./session"

const ID = /^[0-9a-f]{32}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export function cookieFor(
  request: Request,
  known?: { device: string; fresh: boolean }
) {
  // Callers that also read the device (the image library's hidden list) pass
  // it in, so both see the same id on a first request instead of two random ones.
  const { device, fresh } = known ?? deviceId(request)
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

export async function worker(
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

export function relay(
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

export async function startImageJob(request: Request, body: Record<string, unknown>) {
  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)
  const identity = cookieFor(request)
  const { setCookie } = identity
  try {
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
    if (request.signal.aborted) return fail(408, "Image request stopped.")
    return {
      setCookie,
      result: renderImage(request, body, conversation, identity).catch(() =>
        fail(503, "The image service is unavailable.")
      ),
    }
  } catch {
    return fail(503, "The image service is unavailable.")
  }
}

async function renderImage(
  request: Request,
  body: Record<string, unknown>,
  conversation: string | null,
  identity: ReturnType<typeof cookieFor>
) {
  const { setCookie } = identity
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
      !request.signal.aborted &&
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
