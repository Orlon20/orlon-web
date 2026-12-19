/**
 * One error vocabulary for Chat, Image, 3D and Discover. Provider text never
 * reaches the UI: only a category, a short explanation, safe codes and a
 * stable reference do.
 */
export type ErrorCategory =
  | "rate_limit"
  | "provider"
  | "model"
  | "connection"
  | "usage"
  | "empty"
  | "image"
  | "auth"
  | "attachment"
  | "context"
  | "too_long"
  | "unknown"

export type ErrorAction = "plans" | "signin" | "new_chat" | "edit"

export type NormalizedError = {
  /** Stable request id. The same request always maps to this id. */
  requestId: string
  category: ErrorCategory
  title: string
  message: string
  /** Short support reference derived from requestId. */
  reference: string
  /** Safe backend code, when one exists. */
  code?: string
  status?: number
  /** Retry can start after this interval (rate limits). */
  retryAfterMs: number
  retry: boolean
  action?: ErrorAction
}

const has = (text: string, pattern: RegExp) => pattern.test(text)

const AUTH = new Set([
  "authentication_error",
  "authentication_required",
  "auth_required",
  "sign_in_required",
  "not_signed_in",
  "signed_out",
  "session_expired",
  "unauthorized",
])

const USAGE = new Set([
  "daily_limit_reached",
  "usage_limit",
  "usage_limit_reached",
  "quota_exceeded",
  "guest_image_limit",
  "image_limit",
  "payment_required",
])

// Limits that are not "your allowance is used". Each gets its own message:
// telling someone their plan is used up when it is not sends them to a usage
// page that shows plenty left.
const THREE_D_LIMIT = new Set([
  "model3d_limit",
  "draft3d_limit",
  "review3d_limit",
  "model3d_busy",
])
const FREE_TODAY = new Set(["free_today", "free_today_limit"])
const TOO_COSTLY = new Set(["request_cost", "allowance_too_low"])
const NEEDS_PLAN = new Set(["plan_required", "paid_locked"])
const GUEST_LIMIT = new Set(["guest_limit", "guest_chat_limit"])

// A picture request carries one reference image: the image service cannot take
// several at once. This is a fixable attachment issue, not a failed generation.
const IMAGE_REFERENCE_LIMIT = new Set(["image_reference_limit"])
const IMAGE_REFERENCE_INVALID = new Set(["image_reference_invalid"])
const IMAGE_PROMPT_REQUIRED = new Set(["image_prompt_required"])

/** A short, server-written explanation is shown as it is; anything else falls back. */
function serverSentence(raw: string, fallback: string) {
  const text = raw.trim()
  return text.length >= 12 && text.length <= 220 && !/[{}<>]/.test(text)
    ? text
    : fallback
}

const RATE = new Set([
  "rate_limit",
  "rate_limited",
  "rate_limit_exceeded",
  "too_many_requests",
  "search_busy",
  "home_busy",
  "busy",
])

const MODEL = new Set([
  "model_limit",
  "model_not_found",
  "model_removed",
  "invalid_model",
  "unknown_model",
  "model_not_allowed",
])

const PROVIDER = new Set([
  "server_error",
  "provider_error",
  "provider_unavailable",
  "upstream_error",
  "model_unavailable",
  "model_not_available",
  "service_unavailable",
  "bad_gateway",
  "gateway_timeout",
])

const EMPTY = new Set([
  "empty_response",
  "no_response",
  "no_content",
  "empty_answer",
])

const IMAGE = new Set([
  "image_capacity",
  "image_failed",
  "image_error",
  "image_generation_failed",
  "image_timeout",
  "image_unavailable",
])

export function errorReference(requestId: string) {
  let hash = 2166136261
  for (let i = 0; i < requestId.length; i++) {
    hash ^= requestId.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `ORL-${(hash >>> 0).toString(16).toUpperCase().padStart(8, "0")}`
}

function retryAfterFrom(raw: string): number {
  try {
    const parsed = JSON.parse(raw)
    // `retryAfterMs` is already milliseconds; only the second-named fields
    // need the small-value heuristic.
    const ms =
      parsed?.retryAfterMs ?? parsed?.error?.retryAfterMs
    if (typeof ms === "number" && Number.isFinite(ms) && ms >= 0) return ms
    const value =
      parsed?.retryAfter ??
      parsed?.retry_after ??
      parsed?.error?.retryAfter ??
      parsed?.error?.retry_after
    if (typeof value === "number" && Number.isFinite(value)) {
      return value < 1000 ? value * 1000 : value
    }
    if (typeof value === "string" && /^\d+$/.test(value)) {
      const n = Number(value)
      return n < 1000 ? n * 1000 : n
    }
  } catch {
    // Plain text below.
  }
  const match = raw.match(
    /\b(?:in|after)\s+(\d{1,3})\s*(s|sec|secs|seconds?|m|min|mins|minutes?)\b/i
  )
  if (!match) return 0
  const n = Number(match[1])
  return /^m/i.test(match[2]) ? n * 60_000 : n * 1000
}

export function normalizeError({
  surface,
  requestId,
  raw = "",
  code = "",
  status = 0,
  retry = true,
}: {
  surface: "chat" | "image" | "3d"
  requestId: string
  raw?: string
  code?: string
  status?: number
  retry?: boolean
}): NormalizedError {
  const lower = `${raw} ${code}`.toLowerCase()
  const normalizedCode = code.toLowerCase()
  const reference = errorReference(requestId)
  const base = {
    requestId,
    reference,
    code: code || undefined,
    status: status || undefined,
  }

  const unavailable = (): NormalizedError =>
    ({
      ...base,
      category: "provider",
      title: "This model is temporarily unavailable",
      message:
        "This model is temporarily unavailable. Try again in a moment, or choose another model.",
      retry,
      retryAfterMs: retryAfterFrom(raw),
    })

  if (
    AUTH.has(normalizedCode) ||
    status === 401 ||
    has(lower, /sign in|sign-in|unauthor|session expired|not signed in/)
  ) {
    return {
      ...base,
      category: "auth",
      title: surface === "image" ? "Sign in to create images" : "Sign in to continue",
      message: surface === "image"
        ? "Sign in to Orlon, then send your image prompt again."
        : "This needs an account. Sign in and send your request again.",
      retry: false,
      retryAfterMs: 0,
      action: "signin",
    }
  }

  if (
    surface === "3d" &&
    (normalizedCode === "guest_limited" ||
      normalizedCode === "account_required" ||
      has(lower, /create a free account/))
  ) {
    return {
      ...base,
      category: "auth",
      title: "Sign in to create 3D models",
      message: serverSentence(raw, "Create a free account to make 3D models."),
      retry: false,
      retryAfterMs: 0,
      action: "signin",
    }
  }

  // 3D models are validated against the 3D catalog, which can differ from the
  // model list shown in the picker. An explicit model that isn't in it (or a
  // model the plan doesn't include) cannot work by retrying.
  if (
    surface === "3d" &&
    (MODEL.has(normalizedCode) ||
      normalizedCode === "model_unavailable" ||
      has(
        lower,
        /available for 3d|available on your plan|model.{0,24}(?:turned off|removed|not found|unavailable)/
      ))
  ) {
    return {
      ...base,
      category: "model",
      title: "That model isn't available for 3D",
      message: serverSentence(
        raw,
        "It isn't available for 3D builds on your plan. Choose another model and try again."
      ),
      retry: false,
      retryAfterMs: 0,
    }
  }

  if (surface === "3d" && normalizedCode === "moderated") {
    return {
      ...base,
      category: "model",
      title: "That description can't be built",
      message: serverSentence(raw, "Try describing something else."),
      retry: false,
      retryAfterMs: 0,
      action: "edit",
    }
  }

  if (surface === "3d" && normalizedCode === "not_found") {
    return {
      ...base,
      category: "model",
      title: "That model is gone",
      message: serverSentence(raw, "It may have been deleted. Start a new model or try again."),
      retry: false,
      retryAfterMs: 0,
    }
  }

  if (
    surface === "3d" &&
    (normalizedCode === "too_large" ||
      status === 413 ||
      has(lower, /under 1,?000|too large|too long|too big/))
  ) {
    return {
      ...base,
      category: "too_long",
      title: "That request is too large",
      message: serverSentence(raw, "Shorten the description or use a smaller picture, then try again."),
      retry: false,
      retryAfterMs: 0,
      action: "edit",
    }
  }

  if (
    surface === "3d" &&
    (normalizedCode === "bad_request" ||
      status === 400 ||
      status === 422 ||
      has(lower, /describe what to build|that picture|choose an ai model|can read pictures/))
  ) {
    if (has(lower, /choose an ai model|read pictures/)) {
      return {
        ...base,
        category: "model",
        title: "That model can't read pictures",
        message: serverSentence(raw, "Choose a model that can see pictures, then try again."),
        retry: false,
        retryAfterMs: 0,
      }
    }
    if (has(lower, /picture|image|photo/)) {
      return {
        ...base,
        category: "attachment",
        title: "That picture couldn't be used",
        message: serverSentence(raw, "That picture couldn't be read. Try another one."),
        retry: false,
        retryAfterMs: 0,
        action: "edit",
      }
    }
    return {
      ...base,
      category: "attachment",
      title: has(lower, /describe/)
        ? "Describe what to build"
        : "Check the description and try again",
      message: serverSentence(raw, "Add a short description of the model, then try again."),
      retry: false,
      retryAfterMs: 0,
      action: "edit",
    }
  }

  if (surface === "3d" && normalizedCode === "ip_limit") {
    return {
      ...base,
      category: "rate_limit",
      title: "Too much use from this network",
      message: serverSentence(
        raw,
        "There has been a lot of use from this network. Try again later."
      ),
      retry: false,
      retryAfterMs: 0,
    }
  }

  if (surface === "3d" && normalizedCode === "free_capacity") {
    return {
      ...base,
      category: "rate_limit",
      title: "Free 3D builds are at capacity",
      message: serverSentence(
        raw,
        "Free access is full right now. Try again after midnight UTC."
      ),
      retry,
      retryAfterMs: retryAfterFrom(raw),
    }
  }

  if (surface === "3d" && normalizedCode === "global_limit") {
    return {
      ...base,
      category: "provider",
      title: "3D builds are unavailable right now",
      message: serverSentence(
        raw,
        "Orlon reached its build safeguard for now. Try again later."
      ),
      retry,
      retryAfterMs: retryAfterFrom(raw),
    }
  }

  if (surface === "3d" && normalizedCode === "usage_unavailable") {
    return {
      ...base,
      category: "usage",
      title: "Your build allowance is unavailable",
      message: serverSentence(raw, "Try again in a moment."),
      retry,
      retryAfterMs: retryAfterFrom(raw),
    }
  }

  if (surface === "3d" && normalizedCode === "upstream") {
    return {
      ...base,
      category: "provider",
      title: "The 3D build couldn't finish",
      message: serverSentence(raw, "The model didn't complete this build. Try again shortly."),
      retry,
      retryAfterMs: retryAfterFrom(raw),
    }
  }

  // A model that is no longer in the plan is not a passing outage: retrying
  // the same model cannot work, so say what to do instead.
  if (
    surface === "chat" &&
    (MODEL.has(normalizedCode) ||
      has(
        lower,
        /available on your plan|plan.{0,24}(?:doesn.t|does not) include|model.{0,24}(?:turned off|removed|not found)/
      ))
  ) {
    return {
      ...base,
      category: "model",
      title:
        normalizedCode === "model_limit"
          ? "This model is at its limit"
          : normalizedCode === "model_not_allowed"
            ? "Auto couldn't find a model for this"
            : "That model isn't available",
      message:
        normalizedCode === "model_limit"
          ? "You've used this model's messages for now. Pick another model, or wait for its limit to reset."
          : normalizedCode === "model_not_allowed"
            ? "None of the models Auto can use here handle this request, such as reading pictures. Choose a model from the menu, or sign in for more."
            : "It isn't available right now. Choose another model and try again.",
      retry: false,
      retryAfterMs: 0,
    }
  }

  if (THREE_D_LIMIT.has(normalizedCode)) {
    const high = normalizedCode === "model3d_limit"
    const busy = normalizedCode === "model3d_busy"
    return {
      ...base,
      category: "usage",
      title: busy
        ? "High quality is at capacity today"
        : high
          ? "You've used today's high quality 3D models"
          : "You've used today's 3D drafts",
      message: serverSentence(
        raw,
        busy || high
          ? "Drafts still work, and more come tomorrow."
          : "More come tomorrow."
      ),
      retry: false,
      retryAfterMs: 0,
      ...(high ? { action: "plans" as const } : {}),
    }
  }

  if (FREE_TODAY.has(normalizedCode)) {
    return {
      ...base,
      category: "model",
      title: "Today's free messages with this model are used",
      message: serverSentence(
        raw,
        "Pick another model to keep going. This one is back tomorrow."
      ),
      retry: false,
      retryAfterMs: 0,
    }
  }

  if (TOO_COSTLY.has(normalizedCode)) {
    return {
      ...base,
      category: "usage",
      title: "That request is bigger than what's left",
      message:
        "Try a shorter message or a lighter model. Your allowance resets automatically.",
      retry: false,
      retryAfterMs: 0,
      action: "plans",
    }
  }

  if (NEEDS_PLAN.has(normalizedCode)) {
    return {
      ...base,
      category: "model",
      title: "That model needs a paid plan",
      message: "Choose another model, or see what the plans include.",
      retry: false,
      retryAfterMs: 0,
      action: "plans",
    }
  }

  if (GUEST_LIMIT.has(normalizedCode)) {
    return {
      ...base,
      category: "auth",
      title: "You've used your guest messages",
      message: "Create a free account to keep chatting.",
      retry: false,
      retryAfterMs: 0,
      action: "signin",
    }
  }

  if (USAGE.has(normalizedCode)) {
    const pictures = surface === "image" || normalizedCode.includes("image")
    return {
      ...base,
      category: "usage",
      title: pictures
        ? "You've hit your image usage limit"
        : "You've reached your usage limit",
      message: pictures
        ? "Your picture allowance is used for now. It resets automatically, or you can review the plans."
        : "Your plan's allowance is used for now. It resets automatically, or you can review the plans.",
      retry: false,
      retryAfterMs: 0,
      action: "plans",
    }
  }

  if (RATE.has(normalizedCode) || status === 429) {
    const retryAfterMs = retryAfterFrom(raw) || 5000
    return {
      ...base,
      category: "rate_limit",
      title: "Too many requests",
      message:
        "Orlon is handling a lot right now. Wait a moment, then try again.",
      retry,
      retryAfterMs,
    }
  }

  // A stream that went silent is a connection problem, not an unknown
  // failure: the answer may be safe to ask for again.
  if (
    normalizedCode === "stalled" ||
    has(
      lower,
      /stopped responding|stopped arriving|stream (?:stalled|timed out)/
    )
  ) {
    return {
      ...base,
      category: "connection",
      title: surface === "3d" ? "The 3D build stopped" : "The answer stopped",
      message: surface === "3d"
        ? "The connection ended before the model was ready. Try again."
        : "The connection went quiet before the answer finished. Try again.",
      retry,
      retryAfterMs: 0,
    }
  }

  if (surface === "image" && normalizedCode === "image_capacity") {
    return {
      ...base,
      category: "image",
      title: "Pictures are temporarily at capacity",
      message:
        "The image service is full right now. Try again in a few minutes.",
      retry,
      retryAfterMs: retryAfterFrom(raw),
    }
  }

  if (surface === "image" && IMAGE.has(normalizedCode)) {
    return {
      ...base,
      category: "image",
      title: "Unable to generate your image",
      message: "The image service couldn't finish that. Try again.",
      retry,
      retryAfterMs: retryAfterFrom(raw),
    }
  }

  // Status and explicit provider codes win over prose: a 5xx that mentions a
  // quota is still a provider failure, never the person's plan limit.
  if (
    PROVIDER.has(normalizedCode) ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return unavailable()
  }

  if (
    has(
      lower,
      /you(?:['\u2019]ve| have) (?:used|reached)|your (?:plan|daily|weekly|monthly|guest).{0,32}(?:limit|allowance)|usage limit|allowance (?:is|has|for)|(?:daily|weekly|monthly) (?:limit|allowance)|resets (?:at|in)|plan['\u2019]s limit/
    )
  ) {
    return {
      ...base,
      category: "usage",
      title: "You've reached your usage limit",
      message:
        "Your plan's allowance is used for now. It resets automatically, or you can review the plans.",
      retry: false,
      retryAfterMs: 0,
      action: "plans",
    }
  }

  if (has(lower, /\b429\b|too many requests|rate[_ ]?limit|slow down/)) {
    return {
      ...base,
      category: "rate_limit",
      title: "Too many requests",
      message:
        "Orlon is handling a lot right now. Wait a moment, then try again.",
      retry,
      retryAfterMs: retryAfterFrom(raw) || 5000,
    }
  }

  if (
    has(
      lower,
      /provider|upstream|service unavailable|bad gateway|gateway timeout|model.*not.*available|server error|internal server/
    )
  ) {
    return unavailable()
  }

  if (
    has(
      lower,
      /fetch failed|failed to fetch|networkerror|network error|connection|econn|timeout|timed out|offline|socket|dns|could(?: not|n.t) be reached|interrupted/
    )
  ) {
    return {
      ...base,
      category: "connection",
      title: "Connection interrupted",
      message: "We couldn't reach Orlon. Check your connection and try again.",
      retry,
      retryAfterMs: retryAfterFrom(raw),
    }
  }

  if (
    normalizedCode === "stream_failed" ||
    has(
      lower,
      /orlon couldn.t finish|model can.t answer|something went wrong\. try again|answer right now/
    )
  ) {
    return {
      ...base,
      category: "provider",
      title: "Orlon couldn't finish that answer",
      message:
        "The answer stopped before it could be written. Try again, or choose another model.",
      retry,
      retryAfterMs: 0,
    }
  }

  if (
    EMPTY.has(normalizedCode) ||
    has(
      lower,
      /empty response|didn.t return|no response|returned nothing|empty answer/
    )
  ) {
    if (surface === "3d") {
      return {
        ...base,
        category: "empty",
        title: "The model didn't build anything",
        message:
          "Some models spend their whole reply thinking before they add parts. Try again, or switch the model to Auto.",
        retry,
        retryAfterMs: 0,
      }
    }
    return {
      ...base,
      category: "empty",
      title: "The model didn't return a response",
      message: "Try again. If it keeps happening, choose another model.",
      retry,
      retryAfterMs: 0,
    }
  }

  if (
    has(
      lower,
      /conversation is too long|too many messages|context (?:window|limit)|conversation has reached/
    )
  ) {
    return {
      ...base,
      category: "context",
      title: "Conversation too long",
      message:
        "This chat has reached its context limit. Start a new chat to keep going.",
      retry: false,
      retryAfterMs: 0,
      action: "new_chat",
    }
  }

  if (
    has(lower, /message.*too long|message_too_long|that message is too long/)
  ) {
    return {
      ...base,
      category: "too_long",
      title: "Message too long",
      message: "That message is too long. Shorten it and try again.",
      retry: false,
      retryAfterMs: 0,
      action: "edit",
    }
  }

  if (
    IMAGE_PROMPT_REQUIRED.has(normalizedCode) ||
    has(lower, /describe the image you want to make|describe what you want to (?:make|create)/)
  ) {
    return {
      ...base,
      category: "image",
      title: "Describe the image you want to make",
      message: "Add a short description of the picture, then try again.",
      retry: false,
      retryAfterMs: 0,
      action: "edit",
    }
  }

  if (
    IMAGE_REFERENCE_LIMIT.has(normalizedCode) ||
    has(
      lower,
      /attach (?:a single|at most one|only one) (?:jpeg|png|webp|image)|image generation (?:can|may) (?:use|take) (?:one|a single) reference|one reference image at a time|only one reference image/
    )
  ) {
    return {
      ...base,
      category: "attachment",
      title: "Use one reference image at a time",
      message:
        "Image generation can use one reference image. Remove the extra image and try again.",
      retry: false,
      retryAfterMs: 0,
      action: "edit",
    }
  }

  if (
    IMAGE_REFERENCE_INVALID.has(normalizedCode) ||
    has(
      lower,
      /image generation only accepts (?:one|a single|a) (?:jpeg|png|webp|image)|attach (?:a|one) (?:jpeg|png|webp) image as (?:the|a) reference/
    )
  ) {
    return {
      ...base,
      category: "attachment",
      title: "Attach one image as the reference",
      message:
        "Image generation only accepts one JPEG, PNG or WebP image as a reference. Remove the other files and try again.",
      retry: false,
      retryAfterMs: 0,
      action: "edit",
    }
  }

  if (
    surface !== "image" &&
    (normalizedCode === "no_vision" ||
      has(
        lower,
        /no_vision|unsupported (?:file|attachment|image|media)|(?:file|image|attachment) (?:isn't|is not|not|type|format|too) (?:supported|allowed|valid)|can't (?:see|read|open) (?:images|attachments|files)|must not contain image|invalid attachment/
      ))
  ) {
    return {
      ...base,
      category: "attachment",
      title: "That attachment isn't supported",
      message:
        "This model can't open that attachment. Remove it or use a model that can see images.",
      retry: false,
      retryAfterMs: 0,
      action: "edit",
    }
  }

  if (surface === "image") {
    return {
      ...base,
      category: "image",
      title: "Unable to generate your image",
      message: "The image service couldn't finish that. Try again.",
      retry,
      retryAfterMs: retryAfterFrom(raw),
    }
  }

  if (status >= 500) {
    return unavailable()
  }

  return {
    ...base,
    category: "unknown",
    // The title already says it failed; the message says what to do, instead of repeating it.
    title: "Something went wrong",
    message: "Try again. If it keeps happening, pick another model.",
    retry,
    retryAfterMs: retryAfterFrom(raw),
  }
}
