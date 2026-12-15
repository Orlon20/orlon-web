import { readImageModelConfig } from "@/lib/admin/image-model-store"
import { adminApi, ownerApiKey } from "@/lib/admin/server"
import { apiFetch } from "./api-client"
import { safeUpstreamMessage } from "./error-text"
import { generateDirectImage } from "./image-direct"
import { generateFallbackImage } from "./image-fallback"
import { generateMartLLMImage } from "./image-martllm"
import { webFetch } from "./legacy-web"
import { fail } from "./route-utils"
import {
  assertSameOrigin,
  deviceCookie,
  deviceId,
  getSession,
  orlonHeaders,
  SESSION_COOKIE,
  sessionToken,
  throttled,
} from "./session"

const ID = /^[0-9a-f]{32}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const DAY_MS = 24 * 60 * 60 * 1000
const WEEK_MS = 7 * DAY_MS

let cachedImagesOpen: { value: boolean; until: number } | null = null
const overrideUsageByUser = new Map<string, number[]>()

async function isImagesOpen(): Promise<boolean> {
  if (cachedImagesOpen && Date.now() < cachedImagesOpen.until) {
    return cachedImagesOpen.value
  }
  let key: string
  try {
    key = ownerApiKey()
  } catch {
    return true
  }
  try {
    const data = await adminApi<{ config?: { imagesOpen?: unknown } }>(
      key,
      "/config"
    )
    const open = data?.config?.imagesOpen !== false
    cachedImagesOpen = { value: open, until: Date.now() + 15_000 }
    return open
  } catch {
    return cachedImagesOpen?.value ?? true
  }
}

function localOverrideCounts(username: string): { day: number; week: number } {
  const now = Date.now()
  const key = username.toLowerCase()
  const list = (overrideUsageByUser.get(key) ?? []).filter(
    (t) => now - t < WEEK_MS
  )
  if (list.length > 0) overrideUsageByUser.set(key, list)
  else overrideUsageByUser.delete(key)
  const day = list.filter((t) => now - t < DAY_MS).length
  return { day, week: list.length }
}

export function recordLocalOverrideImage(username: string): void {
  const key = username.toLowerCase()
  const now = Date.now()
  const list = (overrideUsageByUser.get(key) ?? []).filter(
    (t) => now - t < WEEK_MS
  )
  list.push(now)
  overrideUsageByUser.set(key, list)
  if (overrideUsageByUser.size > 2000) {
    const oldest = overrideUsageByUser.keys().next().value
    if (oldest) overrideUsageByUser.delete(oldest)
  }
}

export type ImageOverridePolicyResult =
  | { ok: true }
  | { ok: false; status: number; code: string; error: string }

/**
 * Enforces kill-switch, account status, rate limits, and daily/weekly image
 * allowances before invoking a server-side image provider override (MartLLM or
 * Workers AI), so overriding the default worker never bypasses access controls.
 */
export async function enforceImageOverridePolicy(
  request: Request,
  input: { token: string; device: string; username: string }
): Promise<ImageOverridePolicyResult> {
  if (throttled(request, "image-override")) {
    return {
      ok: false,
      status: 429,
      code: "rate_limited",
      error: "Too many image requests right now. Try again in a moment.",
    }
  }
  const open = await isImagesOpen()
  if (!open) {
    return {
      ok: false,
      status: 503,
      code: "images_paused",
      error: "Image creation is currently paused.",
    }
  }
  try {
    const reply = await apiFetch("/v1/usage", {
      headers: orlonHeaders(input.device, input.token),
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(5_000)]),
    })
    if (reply.status === 401) {
      return {
        ok: false,
        status: 401,
        code: "unauthorized",
        error: "Sign in to create images.",
      }
    }
    if (reply.status === 403) {
      return {
        ok: false,
        status: 403,
        code: "forbidden",
        error: "Your account cannot create images right now.",
      }
    }
    if (reply.ok) {
      const data = (await reply.json().catch(() => null)) as {
        images?: {
          day?: { spent?: unknown; limit?: unknown }
          week?: { spent?: unknown; limit?: unknown }
        }
      } | null
      const local = localOverrideCounts(input.username)
      const dayLimit =
        typeof data?.images?.day?.limit === "number" ? data.images.day.limit : null
      const daySpent =
        typeof data?.images?.day?.spent === "number" ? data.images.day.spent : 0
      const weekLimit =
        typeof data?.images?.week?.limit === "number" ? data.images.week.limit : null
      const weekSpent =
        typeof data?.images?.week?.spent === "number" ? data.images.week.spent : 0
      if (
        (dayLimit !== null && (dayLimit === 0 || daySpent + local.day >= dayLimit)) ||
        (weekLimit !== null && (weekLimit === 0 || weekSpent + local.week >= weekLimit))
      ) {
        return {
          ok: false,
          status: 429,
          code: "USAGE_LIMIT_REACHED",
          error: "You have reached your image limit for now.",
        }
      }
    }
  } catch {
    // Allow through if the usage telemetry call briefly times out; auth was already verified.
  }
  return { ok: true }
}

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
  } else if (!reply.ok) {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>
      const rawError =
        typeof parsed.error === "string"
          ? parsed.error
          : typeof parsed.message === "string"
            ? parsed.message
            : ""
      const code = typeof parsed.code === "string" ? parsed.code : undefined
      body = JSON.stringify({
        ...parsed,
        error: safeUpstreamMessage(rawError, { status: reply.status, code }),
      })
    } catch {
      body = JSON.stringify({
        error: safeUpstreamMessage("", { status: reply.status }),
      })
    }
  }
  return new Response(body, { status: reply.status, headers })
}

/**
 * `next dev` only: the image worker has no public address, so when it can't
 * be reached the picture comes straight from the image API instead (see
 * image-direct.ts). Returns null outside development.
 */
async function directForDev(
  request: Request,
  body: Record<string, unknown>,
  setCookie: string | null
): Promise<Response | null> {
  if (process.env.NODE_ENV !== "development") return null
  const token = sessionToken(request)
  if (!token) return fail(401, "Sign in to create images.")
  if (typeof body.prompt !== "string" || !body.prompt.trim()) return null
  const image =
    typeof body.image === "string"
      ? body.image
      : typeof body.image_512 === "string"
        ? body.image_512
        : null
  const result = await generateDirectImage({
    prompt: body.prompt.trim(),
    image,
    token,
    signal: request.signal,
    fetcher: (path, init) => apiFetch(path, init),
  })
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  })
  if (setCookie) headers.append("Set-Cookie", setCookie)
  return result.ok
    ? new Response(JSON.stringify({ ...result.image, conversation_id: null }), { status: 200, headers })
    : new Response(JSON.stringify(result.body), { status: result.status, headers })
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
      result: renderImage(request, body, conversation, identity).catch(
        async () =>
          (await directForDev(request, body, setCookie).catch(() => null)) ??
          fail(503, "The image service is unavailable.")
      ),
    }
  } catch (error) {
    // Usually the image worker is unreachable (no WEB binding locally), which
    // otherwise only surfaces as a 503.
    const direct = await directForDev(request, body, setCookie).catch(() => null)
    if (direct) return { setCookie, result: Promise.resolve(direct) }
    console.error(
      "image: couldn't reach the image worker",
      error instanceof Error ? error.message : String(error)
    )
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
  const promptText = typeof body.prompt === "string" ? body.prompt.trim() : ""
  const editing = Boolean(body.image || body.image_512 || body.reference_id)
  const small =
    typeof body.image_512 === "string"
      ? body.image_512
      : typeof body.image === "string"
        ? body.image
        : null

  // Check admin-configured underlying image model (MartLLM or Workers AI override).
  const configured = await readImageModelConfig().catch(() => null)
  if (
    configured &&
    configured.provider !== "default" &&
    promptText &&
    !request.signal.aborted &&
    (!editing || small)
  ) {
    const session = await getSession(request)
    if (session.state !== "signedIn") {
      const res = fail(401, "Sign in to create images.")
      if (setCookie) res.headers.append("Set-Cookie", setCookie)
      return res
    }
    const { device } = deviceId(request)
    const policy = await enforceImageOverridePolicy(request, {
      token: session.token,
      device,
      username: session.user.username,
    })
    if (!policy.ok) {
      const headers = new Headers({
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      })
      if (setCookie) headers.append("Set-Cookie", setCookie)
      return new Response(
        JSON.stringify({ error: policy.error, code: policy.code }),
        { status: policy.status, headers }
      )
    }

    const targetModel =
      configured.provider === "martllm"
        ? editing
          ? configured.editModel
          : configured.generateModel
        : undefined
    if (configured.provider === "martllm" && targetModel) {
      const martImage = await generateMartLLMImage({
        model: targetModel,
        prompt: promptText,
        image: editing ? small : null,
        signal: request.signal,
      }).catch(() => null)
      if (martImage) {
        recordLocalOverrideImage(session.user.username)
        const headers = new Headers({
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        })
        if (setCookie) headers.append("Set-Cookie", setCookie)
        return new Response(
          JSON.stringify({ ...martImage, conversation_id: conversation }),
          { status: 200, headers }
        )
      }
      if (!configured.fallbackToDefault) {
        return fail(
          503,
          "The configured image model couldn't finish that request. Try again."
        )
      }
    } else if (configured.provider === "workers-ai") {
      const cfImage = await generateFallbackImage({
        prompt: editing
          ? `Edit the reference image: ${promptText}`
          : promptText,
        image: editing ? small : null,
      }).catch(() => null)
      if (cfImage) {
        recordLocalOverrideImage(session.user.username)
        const headers = new Headers({
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        })
        if (setCookie) headers.append("Set-Cookie", setCookie)
        return new Response(
          JSON.stringify({ ...cfImage, conversation_id: conversation }),
          { status: 200, headers }
        )
      }
    }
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
  if (reply.ok && !/"(?:id|src|b64_json|url)"\s*:/.test(text)) {
    console.warn(
      "image: upstream answered OK without a picture",
      JSON.stringify({ status: reply.status, body: text.slice(0, 300) })
    )
  }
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
    const serviceUnavailable =
      reply.status >= 500 ||
      /image_capacity|temporarily at capacity|capacity/i.test(text)
    if (
      !request.signal.aborted &&
      serviceUnavailable &&
      sessionToken(request) &&
      typeof body.prompt === "string" &&
      body.prompt.trim() &&
      (!editing || small)
    ) {
      console.warn(
        "image: primary failed, trying fallback",
        JSON.stringify({ status: reply.status, editing, text: text.slice(0, 160) })
      )
      const fallback = await generateFallbackImage({
        prompt: editing
          ? `Edit the reference image: ${body.prompt.trim()}`
          : body.prompt.trim(),
        image: small,
      }).catch((error) => {
        console.error(
          "image: fallback failed",
          error instanceof Error ? error.message : String(error)
        )
        return null
      })
      if (!fallback)
        console.error("image: fallback returned nothing", JSON.stringify({ editing }))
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
