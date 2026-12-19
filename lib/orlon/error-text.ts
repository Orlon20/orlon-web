/**
 * Sanitising upstream error text before it leaves the server.
 *
 * `lib/errors.ts` already stops provider text reaching the *interface*, but by
 * then it has crossed the network, been written to a response body and possibly
 * a log. Upstream errors are the one place a provider's internals leak into
 * Orlon: API keys echoed back in a 401, signed URLs, organisation ids, request
 * ids, stack frames.
 *
 * So there are two jobs here, and they are different:
 *
 * 1. `redact()` removes anything that looks like a credential or an internal
 *    detail, and is applied to every upstream string before it is stored or
 *    logged.
 * 2. `safeUpstreamMessage()` decides what the person is told. A short message
 *    the backend wrote for them ("You have used today's messages") is kept,
 *    because it is more useful than a generic sentence. Anything that looks
 *    like provider output is replaced by a status-appropriate sentence.
 */

/** Anything that must never be repeated: keys, tokens, signed query values. */
const SECRET_PATTERNS: Array<[RegExp, string]> = [
  // OpenAI-style and generic provider keys.
  [/\bsk-[A-Za-z0-9._-]{8,}/g, "[key]"],
  [/\bsk_(?:live|test)_[A-Za-z0-9._-]{8,}/g, "[key]"],
  [/\bthk_(?:live|test)_[A-Za-z0-9._-]+/g, "[key]"],
  [/\bull_[A-Za-z0-9._-]{6,}/g, "[key]"],
  [/\bAIza[0-9A-Za-z_-]{20,}/g, "[key]"],
  [/\bgsk_[A-Za-z0-9]{8,}/g, "[key]"],
  [/\b(?:or|cf|key)-[A-Za-z0-9_-]{16,}/g, "[key]"],
  // "Bearer abc", "api_key=abc", "token: abc".
  [/\b(bearer|authorization)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [redacted]"],
  [/\b(api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password)\b\s*[:=]\s*["']?[^\s"',}]{6,}/gi, "$1=[redacted]"],
  // Signed URLs and query strings carrying credentials.
  [/([?&](?:key|api_key|token|signature|sig|X-Amz-[A-Za-z-]+)=)[^&\s"']{6,}/gi, "$1[redacted]"],
  // Long opaque blobs (session tokens, base64 payloads).
  [/\b[A-Za-z0-9_-]{40,}\b/g, "[redacted]"],
]

/** Stack frames and internal file paths are for the server's log, not a reply. */
const INTERNAL_PATTERNS: Array<[RegExp, string]> = [
  [/\n\s+at\s+[^\n]+/g, ""],
  [/\b(?:node_modules|\.next|webpack|file:\/\/)\/[^\s)]+/g, "[internal]"],
  [/\b(?:TypeError|ReferenceError|SyntaxError|RangeError)\b[^\n]*/g, "[error]"],
]

export function redact(text: string): string {
  let out = String(text ?? "")
  for (const [pattern, replacement] of SECRET_PATTERNS) out = out.replace(pattern, replacement)
  for (const [pattern, replacement] of INTERNAL_PATTERNS) out = out.replace(pattern, replacement)
  return out.replace(/\s+/g, " ").trim().slice(0, 400)
}

/**
 * Whether a message reads as something the product wrote for the person, rather
 * than provider output. Deliberately strict: it is better to show a plain
 * sentence than to show a fragment of an upstream payload.
 */
function isProductMessage(text: string): boolean {
  if (!text || text.length > 180) return false
  if (/[{}[\]<>]/.test(text)) return false
  if (
    /\b(?:https?:\/\/|traceback|stack|error code|request[_ ]id|chatcmpl-|cmpl-|req_|model:|provider|anthropic|openai|deepseek|openrouter|tokenharbor|martllm|gpurouter|tokenrouter|refuseless|fireworks|together|groq|replicate|bedrock|vertex|cloudflare|wallet balance|credit balance|insufficient balance|insufficient[_ ]quota|billing|hold a pass|top up|api[_ -]?key|api-keys|no active plan|official price|no provider is selling|organization|upstream|gateway|econnrefused|etimedout|socket hang up)\b/i.test(
      text
    )
  )
    return false
  if (/[:;]\s*\S/.test(text) && /\b(?:sk-|thk_|ull_|key|token|secret)\b/i.test(text)) return false
  // A sentence: starts with a capital or a number, has a few words.
  return /^[A-Z0-9£$"']/.test(text) && text.split(/\s+/).length >= 2
}

const BY_STATUS: Record<number, string> = {
  400: "That request couldn't be processed. Try rephrasing it.",
  401: "Your session or key isn't valid for this model. Sign in again or pick another model.",
  402: "There aren't enough credits for this model right now.",
  403: "This model isn't available on your plan.",
  404: "That model isn't available any more. Choose another one.",
  408: "The model took too long to respond. Try again.",
  413: "That conversation is too long to send. Start a new chat.",
  422: "That request couldn't be processed. Try rephrasing it.",
  429: "Too many requests right now. Try again in a moment.",
  500: "The model service had a problem. Try again.",
  502: "The model service didn't respond properly. Try again.",
  503: "That model is temporarily unavailable. Try again, or choose another model.",
  504: "The model service timed out. Try again.",
}

const FALLBACK = "The model service couldn't finish that request. Try again."

/**
 * What the person is told about an upstream failure.
 *
 * A curated backend message is passed through (redacted) because it is more
 * useful than a generic line. Everything else becomes a short, honest sentence
 * chosen from the status.
 */
export function safeUpstreamMessage(
  raw: unknown,
  options: { status?: number; code?: string } = {}
): string {
  const rawStr =
    typeof raw === "string"
      ? raw
      : raw && typeof raw === "object" && typeof (raw as { message?: unknown }).message === "string"
        ? (raw as { message: string }).message
        : ""
  const text = redact(rawStr)
  const code = String(options.code || "").toUpperCase()

  // Codes the product owns: their wording is already the product's.
  if (
    code === "DAILY_LIMIT_REACHED" ||
    code === "USAGE_LIMIT_REACHED" ||
    code === "GUEST_CHAT_LIMIT" ||
    code === "IMAGE_CAPACITY" ||
    code === "SIGN_IN_REQUIRED" ||
    code === "USAGE_TRACKING_UNAVAILABLE"
  ) {
    return isProductMessage(text) ? text : FALLBACK
  }

  if (isProductMessage(text) && !/[=[\]]/.test(text)) return text

  const status = Number(options.status) || 0
  return BY_STATUS[status] || FALLBACK
}
