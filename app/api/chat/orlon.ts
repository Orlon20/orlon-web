import { ORLON_ANNOTATION } from "@/lib/orlon/chat-annotations"
import { redact, safeUpstreamMessage } from "@/lib/orlon/error-text"
import { randomBytes } from "crypto"
import { apiFetch } from "@/lib/orlon/api-client"
import { getSession } from "@/lib/orlon/session"
import { budgetMessages } from "@/lib/orlon/context"
import { logTokenBudget, estimateTextTokens } from "@/lib/orlon/token-budget"
import { buildSystemPrompt } from "@/lib/prompt/build"
import {
  orlonThinkingFields,
  type ThinkingEffort,
} from "@/lib/thinking-effort/config"
import {
  createDataStreamResponse,
  formatDataStreamPart,
  type FinishReason,
  type JSONValue,
} from "ai"

const DEVICE_COOKIE = "orlon_device"
const DEVICE_PATTERN = /^[a-f0-9]{32}$/
const GUEST_TIMEOUT_MS = 10_000
/**
 * SSE events that carry the model's private thinking. They are a different
 * channel from the answer, even when their payload looks like a completion.
 */
const REASONING_EVENT =
  /^(?:reasoning|thinking|analysis|thought|chain[-_]?of[-_]?thought)(?:[.:_-].*)?$/i
const guestCache = new Map<
  string,
  { token: string; left?: number; until: number }
>()

type OrlonMessageContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }

type OrlonMessage = {
  role: "system" | "user" | "assistant"
  content: string | OrlonMessageContentPart[]
}

type IncomingAttachment = {
  name?: string
  url?: string
  contentType?: string
}

type IncomingMessage = {
  role?: string
  content?: string
  experimental_attachments?: IncomingAttachment[]
}

export type OrlonChatResult =
  | { type: "response"; response: Response }
  | { type: "error"; message: string; status: number; code?: string }

/**
 * A message the upstream sent for the person to read (an in-band `error`
 * chunk). It is safe to show; anything else the stream throws is not, and is
 * replaced with a plain sentence.
 */
class UpstreamError extends Error {}

type OrlonChatOptions = {
  model: string
  messages: IncomingMessage[]
  /** The person's own instructions, when they set any. */
  instructions?: string
  memories?: string[]
  /** The chat's project, with its shared instructions. */
  project?: { name: string; instructions: string }
  contextBrief?: string
  complexity?: "low" | "medium" | "high"
  timeZone?: string
  /** A complete system prompt for single-purpose callers (the prompt
   *  improver); replaces the chat prompt entirely. */
  rawSystem?: string
  thinkingEffort?: ThinkingEffort | null
  adultConfirmed?: boolean
  request: Request
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie")
  if (!header) return undefined

  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === name) return rest.join("=")
  }

  return undefined
}

function deviceCookie(device: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : ""
  return `${DEVICE_COOKIE}=${device}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure}`
}

function messageText(message: IncomingMessage): string {
  return typeof message.content === "string" ? message.content.trim() : ""
}

function textFromDataUrl(url: string): string | null {
  const comma = url.indexOf(",")
  if (comma === -1) return null

  const metadata = url.slice(0, comma)
  const payload = url.slice(comma + 1)

  try {
    if (metadata.includes(";base64")) {
      return Buffer.from(payload, "base64").toString("utf8")
    }

    return decodeURIComponent(payload)
  } catch {
    return null
  }
}

const MAX_ATTACHMENT_CHARS = 48_000
const MAX_TOTAL_ATTACHMENT_CHARS = 72_000

const TEXT_LIKE_MIME_RE =
  /^(?:text\/|application\/(?:json|ld\+json|javascript|x-javascript|ecmascript|typescript|xml|xhtml\+xml|x-yaml|yaml|toml|sql|x-sh|x-httpd-php|csv|graphql))/i

function attachmentText(attachments: IncomingAttachment[] | undefined): string {
  let text = ""
  let remaining = MAX_TOTAL_ATTACHMENT_CHARS

  for (const attachment of attachments || []) {
    if (remaining <= 0) break
    if (
      typeof attachment.url !== "string" ||
      !attachment.url.startsWith("data:") ||
      (attachment.contentType && !TEXT_LIKE_MIME_RE.test(attachment.contentType))
    ) {
      continue
    }

    const content = textFromDataUrl(attachment.url)?.trim()
    if (!content) continue

    const name =
      typeof attachment.name === "string" && attachment.name
        ? attachment.name.replace(/[\r\n]+/g, " ").slice(0, 200)
        : "attachment"
    const cap = Math.min(MAX_ATTACHMENT_CHARS, remaining)
    const clipped =
      content.length > cap
        ? `${content.slice(0, cap)}\n...[trimmed to fit context budget]...`
        : content
    text += `\n\nAttached file: ${name}\n${clipped}`
    remaining -= Math.min(content.length, cap)
  }

  return text
}

function attachmentImages(
  attachments: IncomingAttachment[] | undefined
): string[] {
  const images: string[] = []

  for (const attachment of attachments || []) {
    if (
      typeof attachment.url !== "string" ||
      typeof attachment.contentType !== "string" ||
      !attachment.contentType.startsWith("image/")
    ) {
      continue
    }

    if (
      attachment.url.startsWith("data:image/") ||
      /^https?:\/\//.test(attachment.url)
    ) {
      images.push(attachment.url)
    }
  }

  return images.slice(0, 4)
}

const PRIOR_UI_FENCE_RE =
  /```(?:orlon-ui|orlon-images|adaptive-ui|intelligent-ui|smart-ui|interactive-ui|adaptive)\b[\s\S]*?```/g

function toOrlonMessages(
  messages: IncomingMessage[],
  options: {
    instructions?: string
    memories?: string[]
    project?: { name: string; instructions: string }
    contextBrief?: string
    complexity?: "low" | "medium" | "high"
    timeZone?: string
    rawSystem?: string
  }
): OrlonMessage[] {
  const result: OrlonMessage[] = []
  // Two system turns, like Orlon's own web app: the standing prompt is the
  // same for everyone (so it caches), the turn part carries only what this
  // turn needs. This route never adds web search, so none is promised.
  const prompt = options.rawSystem ? null : buildSystemPrompt({
    messages,
    instructions: options.instructions,
    memories: options.memories,
    project: options.project,
    contextBrief: options.contextBrief,
    timeZone: options.timeZone,
    search: false,
    complexity: options.complexity,
  })
  // Keep prompt selection on the original history (including UI references),
  // and scale the history token budget by complexity so quick follow-ups stay lean.
  const budgetCap =
    options.complexity === "low"
      ? 12_000
      : options.complexity === "high"
        ? 36_000
        : 24_000
  const history = budgetMessages(
    messages.filter(
      (message): message is IncomingMessage & { role: "user" | "assistant" } =>
        message.role === "user" || message.role === "assistant"
    ),
    budgetCap
  )
  const lastUserIndex = history.reduce(
    (last, message, index) => (message.role === "user" ? index : last),
    -1
  )

  // Keep the leading system prompt strictly immutable across turns so
  // prefix caching hits on [standing + prior history]; place per-turn
  // ephemeral guidance right before the latest user message instead.
  if (options.rawSystem) {
    result.push({ role: "system", content: options.rawSystem })
  } else if (prompt) {
    result.push({ role: "system", content: prompt.standing })
  }

  for (const [index, message] of history.entries()) {
    if (message.role !== "user" && message.role !== "assistant") continue

    let text = messageText(message)
    const isCurrentTurn = index === lastUserIndex
    let images: string[] = []

    if (isCurrentTurn && !options.rawSystem && prompt?.turn) {
      result.push({ role: "system", content: prompt.turn })
    }

    if (isCurrentTurn) {
      text = `${text}${attachmentText(message.experimental_attachments)}`
      images = attachmentImages(message.experimental_attachments)
    } else if (message.role === "assistant") {
      // Strip verbose generated widget/gallery markup from older turns to keep
      // the active context window focused on prose and user decisions.
      const stripped = text.replace(PRIOR_UI_FENCE_RE, "").replace(/\n{3,}/g, "\n\n").trim()
      text = stripped || (text ? "[rendered interactive view]" : "")
    }

    if (message.role === "user" && images.length > 0) {
      const content: OrlonMessageContentPart[] = []
      if (text) content.push({ type: "text", text })
      for (const image of images) {
        content.push({
          type: "image_url",
          image_url: { url: image },
        })
      }
      result.push({ role: "user", content })
      continue
    }

    if (text) {
      result.push({ role: message.role, content: text })
    }
  }

  return result
}

async function readError(
  response: Response,
  fallback: string
): Promise<{ message: string; code?: string }> {
  try {
    const data = await response.json()
    const error = data?.error
    const code = typeof data?.code === "string" ? data.code : undefined

    if (typeof error === "string" && error) {
      return {
        message: safeUpstreamMessage(error, { status: response.status, code }),
        code,
      }
    }

    if (error && typeof error === "object") {
      const message =
        typeof error.message === "string" && error.message ? error.message : fallback
      return {
        message: safeUpstreamMessage(message, {
          status: response.status,
          code: typeof error.code === "string" ? error.code : code,
        }),
        code: typeof error.code === "string" ? error.code : code,
      }
    }
  } catch {
    // Use the fallback below.
  }

  return {
    message: safeUpstreamMessage("", { status: response.status }),
  }
}

async function guestToken(
  device: string
): Promise<
  | { token: string; left?: number }
  | { error: string; status: number; code?: string }
> {
  const cached = guestCache.get(device)
  if (cached && cached.until > Date.now()) {
    return { token: cached.token, left: cached.left }
  }
  try {
    const response = await apiFetch("/v1/auth/guest", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Quark-Device": device,
        "X-Orlon-Client": "web",
      },
      body: JSON.stringify({ device }),
      cache: "no-store",
      signal: AbortSignal.timeout(GUEST_TIMEOUT_MS),
    })

    if (!response.ok) {
      const error = await readError(
        response,
        "Orlon could not start a guest session."
      )
      return {
        error: error.message,
        status: response.status,
        code: error.code,
      }
    }

    const data = await response.json()
    if (!data || typeof data.token !== "string") {
      return {
        error: "Orlon could not start a guest session.",
        status: 502,
      }
    }

    const left = typeof data.left === "number" ? data.left : undefined
    // Cache briefly so a burst of messages from one device asks Orlon once.
    // The token's real expiry belongs to Orlon, so a minute is deliberately
    // short; expired entries are pruned below.
    if (guestCache.size >= 500) {
      const oldest = guestCache.keys().next().value
      if (oldest) guestCache.delete(oldest)
    }
    guestCache.set(device, { token: data.token, left, until: Date.now() + 60_000 })
    return { token: data.token, left }
  } catch (error) {
    console.error("Orlon guest session:", error)
    return {
      error: "Orlon could not start a guest session. Try again.",
      status: 503,
    }
  }
}

export async function orlonChatStream({
  model,
  messages,
  instructions,
  memories,
  project,
  contextBrief,
  complexity,
  timeZone,
  rawSystem,
  thinkingEffort,
  adultConfirmed,
  request,
}: OrlonChatOptions): Promise<OrlonChatResult> {
  const orlonMessages = toOrlonMessages(messages, {
    instructions,
    memories,
    project,
    contextBrief,
    complexity,
    timeZone,
    rawSystem,
  })

  if (!orlonMessages.some((message) => message.role === "user")) {
    return {
      type: "error",
      message: "Add a message before sending.",
      status: 400,
    }
  }

  const existingDevice = readCookie(request, DEVICE_COOKIE)
  const device =
    existingDevice && DEVICE_PATTERN.test(existingDevice)
      ? existingDevice
      : randomBytes(16).toString("hex")
  const setCookie = deviceCookie(device)

  // Signed-in people chat on their own plan; everyone else gets a guest pass.
  const session = await getSession(request)
  if (session.state === "unsure") {
    return {
      type: "error",
      message: "Orlon couldn't confirm your account. Try again.",
      status: 503,
    }
  }
  const guest:
    | { token: string; left?: number }
    | { error: string; status: number; code?: string } =
    session.state === "signedIn"
      ? { token: session.token }
      : await guestToken(device)
  if ("error" in guest) {
    return {
      type: "error",
      message: guest.error,
      status: guest.status,
      code: guest.code,
    }
  }

  logTokenBudget("direct-request", {
    model,
    messageCount: orlonMessages.length,
    systemEstimate: orlonMessages.filter((m) => m.role === "system")
      .reduce((sum, m) => sum + estimateTextTokens(typeof m.content === "string" ? m.content : ""), 0),
    conversationEstimate: orlonMessages.filter((m) => m.role !== "system")
      .reduce((sum, m) => sum + (typeof m.content === "string"
        ? estimateTextTokens(m.content)
        : m.content.reduce((n, p) => n + (p.type === "text" ? estimateTextTokens(p.text) : 0), 0)), 0),
    imageCount: orlonMessages.reduce((n, m) => n + (Array.isArray(m.content)
      ? m.content.filter((p) => p.type === "image_url").length : 0), 0),
  })
  let upstream: Response
  try {
    upstream = await apiFetch("/v1/chat", {
      method: "POST",
      headers: {
        Accept: "text/event-stream",
        "Content-Type": "application/json",
        Authorization: `Bearer ${guest.token}`,
        "X-Quark-Device": device,
        "X-Orlon-Client": "web",
      },
      body: JSON.stringify({
        model,
        messages: orlonMessages,
        max_tokens: 8192,
        ...(adultConfirmed ? { quark_adult: true } : {}),
        // Only set for models that reason; the proxy meters and forwards it.
        ...(thinkingEffort ? orlonThinkingFields(thinkingEffort) : {}),
      }),
      cache: "no-store",
      signal: request.signal,
    })
  } catch (error) {
    console.error("Orlon chat request:", error)
    return {
      type: "error",
      message: "Orlon could not be reached. Try again.",
      status: 503,
    }
  }

  if (!upstream.ok) {
    const error = await readError(
      upstream,
      "The selected model is not available right now."
    )
    return {
      type: "error",
      message: error.message,
      status: upstream.status,
      code: error.code,
    }
  }

  if (!upstream.body) {
    return {
      type: "error",
      message: "Orlon returned an empty response.",
      status: 502,
    }
  }

  const response = createDataStreamResponse({
    headers: {
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
      ...(setCookie ? { "Set-Cookie": setCookie } : {}),
      ...(guest.left !== undefined
        ? { "X-Orlon-Guest-Left": String(guest.left) }
        : {}),
    },
    execute: async (writer) => {
      const input = orlonMessages.findLast((message) => message.role === "user")
      const hasImage =
        Array.isArray(input?.content) &&
        input.content.some((part) => part.type === "image_url")
      const hasFile =
        typeof input?.content === "string"
          ? input.content.includes("\n\nAttached file: ")
          : Array.isArray(input?.content) &&
            input.content.some(
              (part) =>
                part.type === "text" &&
                part.text.includes("\n\nAttached file: ")
            )
      const phase = hasImage ? "image" : hasFile ? "file" : "generation"
      writer.writeMessageAnnotation({
        type: ORLON_ANNOTATION.activity,
        step: { id: "model", phase, state: "active" },
      })
      let preparing = true
      const reader = upstream.body!.getReader()
      const decoder = new TextDecoder()
      let buffer = ""
      let finishReason: FinishReason = "stop"
      let promptTokens = 0
      let completionTokens = 0
      let reportedPromptTokens = false
      let reportedCompletionTokens = false
      let finished = false
      let receivedFinishReason = false
      // The SSE event the next `data:` line belongs to. A named reasoning
      // frame is skipped even when it is shaped like a normal completion, so
      // the model's thinking can never become the visible answer.
      let eventName = ""

      const writeFinish = () => {
        if (finished) return
        finished = true
        const usage =
          promptTokens > 0 || completionTokens > 0
            ? { promptTokens, completionTokens }
            : undefined
        logTokenBudget("direct-finish", {
          model,
          providerPromptTokens: reportedPromptTokens ? promptTokens : null,
          providerCompletionTokens: reportedCompletionTokens ? completionTokens : null,
        })
        writer.write(
          formatDataStreamPart("finish_message", {
            finishReason,
            ...(usage ? { usage } : {}),
          })
        )
      }

      try {
        for (;;) {
          if (request.signal.aborted) break

          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          let newline = buffer.indexOf("\n")

          while (newline >= 0) {
            const line = buffer.slice(0, newline).trim()
            buffer = buffer.slice(newline + 1)

            if (!line) {
              // A blank line ends the SSE event; the next data line starts a
              // new one with its own event name.
              eventName = ""
            } else if (line.startsWith("event:")) {
              eventName = line.slice(6).trim()
            } else if (line.startsWith("data:")) {
              const payload = line.slice(5).trim()

              // A named reasoning frame is the model's private thinking, even
              // when its payload looks like a completion. It is never written
              // to the visible answer.
              if (REASONING_EVENT.test(eventName)) {
                newline = buffer.indexOf("\n")
                continue
              }

              if (payload === "[DONE]") {
                writeFinish()
                return
              }

              if (payload) {
                try {
                  const chunk = JSON.parse(payload)

                  if (chunk?.error) {
                    const errorMessage =
                      typeof chunk.error === "string"
                        ? chunk.error
                        : typeof chunk.error?.message === "string"
                          ? chunk.error.message
                          : "The model stopped answering."
                    throw new UpstreamError(errorMessage)
                  }

                  if (chunk?.usage) {
                    if (typeof chunk.usage.prompt_tokens === "number") {
                      promptTokens = chunk.usage.prompt_tokens
                      reportedPromptTokens = true
                    }
                    if (typeof chunk.usage.completion_tokens === "number") {
                      completionTokens = chunk.usage.completion_tokens
                      reportedCompletionTokens = true
                    }
                  }

                  for (const choice of chunk?.choices || []) {
                    const delta = choice?.delta || {}

                    // Only `content` is the answer. Providers stream their
                    // thinking in sibling fields (`reasoning_content`,
                    // `reasoning`, `thinking`); those are deliberately ignored
                    // so chain-of-thought can never be rendered as the reply.
                    if (typeof delta.content === "string" && delta.content) {
                      if (preparing) {
                        preparing = false
                        writer.writeMessageAnnotation({ type: ORLON_ANNOTATION.activity, step: { id: "model", phase, state: "completed" } })
                      }
                      writer.write(formatDataStreamPart("text", delta.content))
                    }

                    if (typeof choice?.finish_reason === "string") {
                      receivedFinishReason = true
                      finishReason = choice.finish_reason as FinishReason
                    }
                  }
                } catch (error) {
                  if (error instanceof SyntaxError) {
                    // Ignore malformed keepalive or partial chunks.
                  } else {
                    throw error
                  }
                }
              }
            }

            newline = buffer.indexOf("\n")
          }
        }

        if (!request.signal.aborted) {
          if (!receivedFinishReason && !finished) throw new Error("Interrupted stream")
          writeFinish()
        }
      } catch (error) {
        if (preparing && !request.signal.aborted) {
          preparing = false
          writer.writeMessageAnnotation({
            type: ORLON_ANNOTATION.activity,
            step: { id: "model", phase, state: "failed" },
          })
        }
        if (!request.signal.aborted) throw error
      } finally {
        reader.releaseLock()
      }
    },
    onError: (error) => {
      if (request.signal.aborted) return ""
      // Never log the raw upstream text: a provider 401 can echo a key
      // fragment. `redact` is the same filter used before anything is shown.
      console.error(
        "Orlon stream error:",
        redact(error instanceof Error ? error.message : String(error))
      )
      // A message the upstream wrote for the person is shown as written.
      // Everything else (a network failure, a parser error) becomes a plain
      // sentence: internal error text is never surfaced.
      return error instanceof UpstreamError && error.message
        ? safeUpstreamMessage(error.message)
        : "The model could not finish this reply."
    },
  })

  return { type: "response", response }
}
