import {
  normalizeError,
  type ErrorAction,
  type ErrorCategory,
  type NormalizedError,
} from "./errors"

/** One normalized error plus the retry the chat composer can perform. */
export type ChatError = Omit<NormalizedError, "retry"> & {
  retry: "send" | "reply" | null
  scope: "send" | "reply"
  reconnecting?: boolean
}

export type ChatErrorAction = ErrorAction
export type ChatErrorCategory = ErrorCategory

export function newErrorReference() {
  try {
    return `ORL-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`
  } catch {
    return `ORL-${Math.random().toString(36).slice(2, 10).toUpperCase()}`
  }
}

/** Temporary connection loss: a single automatic retry is safe (the same
 * message id makes the server replay an answer it already saved). */
export const canAutoRetry = (error: ChatError) =>
  error.category === "connection" && error.retry === "reply"

/** A stable, bounded id for the page's user message. Orlon uses it to tie a
 * retry to the answer it already has, so the question and charge stay single. */
export function clientIdOf(id: string | null | undefined) {
  const raw =
    typeof id === "string" ? id.replace(/[^A-Za-z0-9-]/g, "").slice(0, 64) : ""
  return raw.length >= 8 ? raw : undefined
}

export function describeChatError({
  phase,
  raw = "",
  code = "",
  status = 0,
  requestId,
  retryAfterMs = 0,
}: {
  phase: "send" | "reply"
  raw?: string
  code?: string
  status?: number
  requestId?: string
  retryAfterMs?: number
}): ChatError {
  const id = requestId || newErrorReference()
  const normalized = normalizeError({
    surface: "chat",
    requestId: id,
    raw,
    code,
    status,
    retry: true,
  })

  // A guest ceiling is a usage limit that the person can clear by signing in,
  // not a plan upgrade or a provider failure.
  if (/guest[_ ](?:chat[_ ])?limit|guests can keep/i.test(`${raw} ${code}`)) {
    normalized.category = "usage"
    normalized.title = "Guest limit reached"
    normalized.message =
      "You've reached the guest chat limit. Sign in or create a free account to keep chatting."
    normalized.retry = false
    normalized.action = "signin"
    normalized.retryAfterMs = 0
  }

  return {
    ...normalized,
    scope: phase,
    retryAfterMs: normalized.retryAfterMs || retryAfterMs || 0,
    retry: normalized.retry ? (phase === "send" ? "send" : "reply") : null,
  }
}

/** The shared presentation shape for the one error component. */
export function toNormalizedError(error: ChatError): NormalizedError {
  const { retry, reconnecting: _reconnecting, scope: _scope, ...rest } = error
  return { ...rest, retry: Boolean(retry) }
}
