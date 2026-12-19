/**
 * Chat through Orlon's own pipeline: the Orlon website's /api/chat/stream,
 * called server-side with the person's session and device cookies (as the
 * Discover proxy does), so web search, research, sources, Discover listings
 * and Smart UI all come from Orlon and Orlon's limits and research allowance
 * apply. Orlon keeps the conversation; this app keeps a local copy and links
 * the two by Orlon's conversation id.
 *
 * Orlon's stream events become the AI SDK data stream: text as text, and
 * everything else (turn ids, activity, sources, listings, the final reply
 * when Orlon corrected it) as message annotations, which are saved with the
 * message so a reload shows the same thing.
 */
import { clientIdOf } from "@/lib/chat-error"
import { CHAT_MODEL3D, extractChatModel3d } from "@/lib/create3d/chat"
import { CHAT_IMAGE, extractChatImage } from "@/lib/create-image/chat"
import {
  ORLON_ANNOTATION,
  type OrlonSource,
} from "@/lib/orlon/chat-annotations"
import { activityTracker } from "@/lib/orlon/chat-activity"
import { safeUpstreamMessage } from "@/lib/orlon/error-text"
import { webFetch } from "@/lib/orlon/legacy-web"
import { deviceCookie, deviceId, SESSION_COOKIE, sessionToken } from "@/lib/orlon/session"
import { logTokenBudget, estimateTextTokens } from "@/lib/orlon/token-budget"
import {
  createDataStreamResponse,
  formatDataStreamPart,
  type JSONValue,
} from "ai"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type IncomingAttachment = { name?: string; url?: string; contentType?: string }
type IncomingMessage = {
  id?: string
  role?: string
  content?: string
  experimental_attachments?: IncomingAttachment[]
}

export type ResearchDepth = "quick" | "standard" | "research" | "deep"

export type PipelineOptions = {
  request: Request
  model: string
  allowModelFallback?: false
  messages: IncomingMessage[]
  /** The person's own instructions and the project's, already combined. */
  instructions?: string
  customInstructions?: boolean
  timeZone?: string
  effort?: string | null
  /** Orlon's conversation for this chat, once linked. */
  conversationId?: string
  /** How hard to search; absent lets Orlon decide (automatic research). */
  depth?: ResearchDepth
  /** The person confirmed a Deep Research run. */
  deep?: boolean
  adultConfirmed?: boolean
  /** Whether this turn may search the web before answering. */
  web?: boolean
  /** The local history changed (an edit), so Orlon's copy must be aligned. */
  edited?: boolean
  /**
   * Sources already gathered by the caller (Monid free lookups). They are
   * shown with the answer alongside whatever the pipeline finds itself.
   */
  extraSources?: OrlonSource[]
  /** The caller already gathered current information for this turn. */
  skipResearch?: boolean
  /**
   * How long an empty answer may have taken before it is not worth retrying.
   * A route that is deterministically out of output room fails again after the
   * same wait, so a slow empty answer is reported at once instead of doubling
   * the delay. Exposed so the behaviour can be tested without a 20s sleep.
   */
  emptyRetryBudgetMs?: number
}

export type PipelineResult =
  | { type: "response"; response: Response }
  | { type: "error"; message: string; status: number; code?: string }

function cookies(request: Request) {
  const token = sessionToken(request)
  const { device, fresh } = deviceId(request)
  return {
    device,
    fresh,
    signedIn: Boolean(token),
    header: [
      `orlon_device=${device}`,
      token ? `${SESSION_COOKIE}=${token}` : "",
    ]
      .filter(Boolean)
      .join("; "),
  }
}

function headers(cookie: string, json = true): HeadersInit {
  return {
    Accept: json ? "application/json" : "text/event-stream",
    "Content-Type": "application/json",
    Cookie: cookie,
    "X-Orlon-Client": "web",
    "User-Agent": "Orlon-Web",
  }
}

const textOf = (m: IncomingMessage) =>
  typeof m.content === "string" ? m.content.trim() : ""

function decodeDataUrl(url: string) {
  const comma = url.indexOf(",")
  if (comma < 0) return null
  const meta = url.slice(5, comma)
  const body = url.slice(comma + 1)
  try {
    return meta.includes(";base64")
      ? Buffer.from(body, "base64").toString("utf8")
      : decodeURIComponent(body)
  } catch {
    return null
  }
}

const MAX_PIPELINE_ATTACHMENT_CHARS = 48_000
const MAX_PIPELINE_TOTAL_CHARS = 72_000

/** This message's files in Orlon's attachment format (images and text). */
function attachmentsOf(message: IncomingMessage) {
  const out: { name: string; size: number; image?: string; text?: string }[] =
    []
  let remainingText = MAX_PIPELINE_TOTAL_CHARS
  for (const a of message.experimental_attachments || []) {
    if (
      out.length >= 4 ||
      typeof a.url !== "string" ||
      !a.url.startsWith("data:")
    )
      continue
    const name = (
      typeof a.name === "string" && a.name ? a.name : "attachment"
    ).slice(0, 200)
    if (
      /^data:image\/(png|jpe?g|webp);/i.test(a.url) &&
      a.url.length <= 4_000_000
    ) {
      out.push({ name, size: Math.round(a.url.length * 0.75), image: a.url })
    } else if (
      remainingText > 0 &&
      (!a.contentType ||
        a.contentType.startsWith("text/") ||
        a.contentType === "application/json" ||
        a.contentType === "application/xml" ||
        a.contentType === "application/javascript" ||
        a.contentType === "application/typescript")
    ) {
      const text = decodeDataUrl(a.url)?.trim()
      if (text) {
        const cap = Math.min(MAX_PIPELINE_ATTACHMENT_CHARS, remainingText)
        const clipped =
          text.length > cap
            ? `${text.slice(0, cap)}\n...[trimmed to fit context budget]...`
            : text
        out.push({ name, size: text.length, text: clipped })
        remainingText -= Math.min(text.length, cap)
      }
    }
  }
  return out
}

/**
 * When the chat here no longer matches Orlon's copy (a retried answer, an
 * edited message), Orlon's copy is cut back to the first message that
 * differs, so the next answer is written from the same history.
 */
async function alignConversation(
  conversationId: string,
  localUsers: string[],
  cookie: string,
  signal: AbortSignal
): Promise<"ok" | "missing"> {
  const reply = await webFetch(
    `/api/conversations/${conversationId}/messages`,
    {
      headers: headers(cookie),
      cache: "no-store",
      signal,
    }
  )
  if (reply.status === 404 || reply.status === 403) return "missing"
  if (!reply.ok) return "ok"
  const data = (await reply.json().catch(() => null)) as unknown
  const list = Array.isArray(data)
    ? data
    : Array.isArray((data as { messages?: unknown })?.messages)
      ? (data as { messages: unknown[] }).messages
      : []
  const users = (
    list as { id?: string; role?: string; content?: string }[]
  ).filter((m) => m && m.role === "USER" && typeof m.id === "string")
  let at = 0
  while (
    at < users.length &&
    at < localUsers.length &&
    String(users[at].content || "").trim() === localUsers[at]
  )
    at++
  if (at < users.length) {
    await webFetch(`/api/conversations/${conversationId}/truncate`, {
      method: "POST",
      headers: headers(cookie),
      body: JSON.stringify({ message_id: users[at].id }),
      cache: "no-store",
      signal,
    }).catch(() => {})
  }
  return "ok"
}

const UI_FENCE_RE =
  /```(?:orlon-ui|orlon-images|adaptive-ui|intelligent-ui|smart-ui|interactive-ui|adaptive)\b[\s\S]*?```/g

const SHOW_IMAGES_RE =
  /\b(?:show|find|send|get|pull|give)\s+(?:me\s+)?(?:some\s+|a\s+|few\s+)?(?:pictures?|photos?|images?|pics?)\s+(?:of|for)\s+([^.!?\n]{2,80})/i

function extractImageSearchQuery(text: string): string | null {
  const match = text.trim().match(SHOW_IMAGES_RE)
  if (!match?.[1]) return null
  return match[1].replace(/\s+(?:please|thanks|thank you)$/i, "").trim() || null
}

/** Restore the original goal and the newest turns when the worker lacks history. */
export function recapOf(messages: IncomingMessage[], lastUserIndex: number) {
  const earlier = messages
    .slice(0, lastUserIndex)
    .filter((message) => (message.role === "user" || message.role === "assistant") && textOf(message))

  const recent = earlier.slice(-6)
  const original = earlier.find((message) => message.role === "user")
  const anchor = original && !recent.includes(original)
    ? `Original request: ${textOf(original).slice(0, 400)}`
    : ""
  const header = "Earlier in this conversation (for context only):"
  let remaining = 4500 - header.length - (anchor ? anchor.length + 1 : 0)
  const excerpts: string[] = []

  for (const message of recent.reverse()) {
    const text = textOf(message)
      .replace(UI_FENCE_RE, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
    if (!text) continue
    const role = message.role === "user" ? "Person" : "Orlon"
    const limit = Math.min(700, remaining - role.length - 4)
    if (limit < 80) break
    const tail = Math.floor(limit / 3)
    const excerpt = text.length > limit
      ? `${text.slice(0, limit - tail - 1)}…${text.slice(-tail)}`
      : text
    const line = `${role}: ${excerpt}`
    excerpts.unshift(line)
    remaining -= line.length + 2
  }

  if (anchor) excerpts.unshift(anchor)
  return excerpts.length ? `${header}\n${excerpts.join("\n\n")}` : ""
}

function sourceOf(raw: unknown): OrlonSource | null {
  if (!raw || typeof raw !== "object") return null
  const s = raw as Record<string, unknown>
  if (typeof s.url !== "string" || !/^https?:\/\//.test(s.url)) return null
  const str = (v: unknown, n: number) =>
    typeof v === "string" ? v.slice(0, n) : undefined
  return {
    url: s.url.slice(0, 2000),
    title: str(s.title, 200) || "",
    site: str(s.site, 120),
    snippet: str(s.snippet, 240),
    published: str(s.published, 40),
    type: str(s.type, 20),
  }
}

/** The SSE frames of a response body, as {event, data}. */
async function* frames(body: ReadableStream<Uint8Array>, signal: AbortSignal) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  const cancel = () => { void reader.cancel().catch(() => {}) }
  signal.addEventListener("abort", cancel, { once: true })
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let boundary: RegExpExecArray | null
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        const block = buffer.slice(0, boundary.index)
        buffer = buffer.slice(boundary.index + boundary[0].length)
        let event = "message"
        const data: string[] = []
        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith("event:")) event = line.slice(6).trim()
          else if (line.startsWith("data:")) data.push(line.slice(5).trimStart())
        }
        if (!data.length) continue
        try {
          yield {
            event,
            data: JSON.parse(data.join("\n")) as Record<string, unknown>,
          }
        } catch {
          /* a malformed frame is skipped */
        }
      }
    }
  } finally {
    signal.removeEventListener("abort", cancel)
    reader.releaseLock()
  }
}

export async function orlonPipelineStream(
  options: PipelineOptions
): Promise<PipelineResult> {
  const { request, messages } = options
  const last = [...messages].reverse().find((m) => m.role === "user")
  const text = last ? textOf(last) : ""
  if (!last || (!text && !(last.experimental_attachments || []).length)) {
    return { type: "error", message: "Message must not be empty.", status: 400 }
  }
  const identity = cookies(request)
  const cookie = identity.header

  // The page's id for this submission. Retries send it again, so Orlon can
  // echo an answer it already saved instead of generating and charging twice.
  const clientId = clientIdOf(last.id)

  let conversationId =
    options.conversationId && UUID.test(options.conversationId)
      ? options.conversationId.toLowerCase()
      : undefined
  const localUsers = messages
    .slice(0, messages.lastIndexOf(last))
    .filter((m) => m.role === "user")
    .map(textOf)
  if (conversationId && options.edited) {
    const state = await alignConversation(
      conversationId,
      localUsers,
      cookie,
      request.signal
    ).catch(() => "ok" as const)
    if (state === "missing") conversationId = undefined
  }

  // A chat Orlon hasn't seen yet carries its earlier turns as context.
  const lastUserIndex = messages.lastIndexOf(last)
  const recap = conversationId ? "" : recapOf(messages, lastUserIndex)
  const instructions = [options.instructions?.trim(), recap]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 25_000)

  const attachments = attachmentsOf(last)
  const baseBody = {
    message: text || "Look at the attached file.",
    ...(options.web !== undefined ? { web: options.web } : {}),
    ...(options.skipResearch ? { research_depth: "quick" } : {}),
    ...(clientId ? { client_id: clientId } : {}),
    ...(options.model ? { model: options.model } : {}),
    ...(options.allowModelFallback === false ? { allow_model_fallback: false } : {}),
    ...(instructions ? { instructions } : {}),
    ...(options.customInstructions !== undefined ? { custom_instructions: options.customInstructions } : {}),
    ...(options.timeZone ? { timezone: options.timeZone } : {}),
    ...(options.effort ? { effort: options.effort } : {}),
    ...(options.deep ? { agent_mode: true } : {}),
    ...(options.adultConfirmed ? { adult: true, quark_adult: true } : {}),
    ...(attachments.length ? { attachments } : {}),
  }
  const ask = (
    conversation: string | undefined,
    depth: ResearchDepth | undefined,
    body = baseBody,
    cookieHeader = cookie
  ) => {
    // The first event should arrive immediately. A hung binding or origin is
    // cut after 30s; the timer is cleared when the response headers land, so
    // it never limits the stream that follows. A client abort still cancels
    // the response body through the request signal.
    logTokenBudget("pipeline-request", {
      model: options.model,
      linkedConversation: Boolean(conversation),
      web: options.web ?? null,
      depth: depth ?? null,
      instructionsEstimate: estimateTextTokens(body.instructions ?? ""),
      messageEstimate: estimateTextTokens(body.message),
      attachmentTextEstimate: (body.attachments ?? []).reduce(
        (sum, attachment) => sum + estimateTextTokens(attachment.text ?? ""), 0
      ),
      imageCount: (body.attachments ?? []).filter((attachment) => Boolean(attachment.image)).length,
    })
    const headerTimeout = new AbortController()
    const timer = setTimeout(() => headerTimeout.abort(), 30_000)
    return webFetch(`/api/chat/stream`, {
      method: "POST",
      headers: headers(cookieHeader, false),
      body: JSON.stringify({
        ...body,
        ...(conversation ? { conversation_id: conversation } : {}),
        ...(depth && depth !== "deep" ? { research_depth: depth } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.any([request.signal, headerTimeout.signal]),
    }).catch((error) => {
      if (headerTimeout.signal.aborted) throw new Error("chat_start_timeout")
      throw error
    }).finally(() => clearTimeout(timer))
  }

  let upstream: Response
  try {
    upstream = await ask(conversationId, options.depth)
  } catch (error) {
    return {
      type: "error",
      ...(error instanceof Error && error.message === "chat_start_timeout" ? { code: "startup_unknown" } : {}),
      message: "Orlon could not be reached. Try again.",
      status: 503,
    }
  }

  // A saved chat can outlive its remote conversation (a guest chat was
  // cleared, an account changed, or an expired workspace). Once, without
  // changing the local history, start the remote side again with the earlier
  // turns as context. A 403 is a real permission answer and is not retried.
  if (conversationId && (upstream.status === 404 || upstream.status === 410)) {
    const retryInstructions = [options.instructions?.trim(), recapOf(messages, lastUserIndex)]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 25_000)
    const retryBody = {
      ...baseBody,
      ...(retryInstructions ? { instructions: retryInstructions } : {}),
    }
    const retry = await ask(undefined, options.depth, retryBody).catch(
      () => null
    )
    if (retry) upstream = retry
  }

  if (!identity.signedIn && upstream.status === 409) {
    const retryInstructions = [options.instructions?.trim(), recapOf(messages, lastUserIndex)]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 25_000)
    const retryBody = {
      ...baseBody,
      ...(retryInstructions ? { instructions: retryInstructions } : {}),
    }
    // The device id is 32 lowercase hex everywhere else; a UUID is not a
    // valid device and would be rejected by Orlon's own validation.
    const retryDevice = Array.from(
      crypto.getRandomValues(new Uint8Array(16)),
      (byte) => byte.toString(16).padStart(2, "0")
    ).join("")
    const freshCookie = `orlon_device=${retryDevice}`
    const retry = await ask(undefined, options.depth, retryBody, freshCookie).catch(
      () => null
    )
    if (retry) upstream = retry
  }

  if (!upstream.ok || !upstream.body)
    return { type: "error", ...(await errorOf(upstream)) }

  // A reply that has started showing is never taken back. Redoing a "thin"
  // searched answer at Research depth used to hide the streamed text, bring
  // back the thinking indicator and run a second full search: 10 to 20 more
  // seconds and a second charge, triggered by any honest "I couldn't confirm".
  // Only an answer that came back empty, so nothing was shown, is retried.

  const first = upstream.body
  const response = createDataStreamResponse({
    headers: {
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
      "Content-Encoding": "identity",
      // Adopt the device identity on the first visit, like the direct path:
      // otherwise every message looks like a brand-new guest.
      ...(identity.fresh ? { "Set-Cookie": deviceCookie(identity.device) } : {}),
    },
    execute: async (writer) => {
      let attempt = 0
      const annotate = (value: Record<string, unknown>) =>
        writer.writeMessageAnnotation(value as unknown as JSONValue)

      const pump = async (
        body: ReadableStream<Uint8Array>,
        holdDone: boolean,
        extraSources: OrlonSource[] = []
      ) => {
        const startedAt = Date.now()
        const track = activityTracker(text, ++attempt)
        const turn = {
          conversationId: "",
          userMessageId: "",
          text: "",
          searched: false,
          failed: false,
          done: null as Record<string, unknown> | null,
        }
        for await (const { event, data } of frames(body, request.signal)) {
          if (request.signal.aborted) break
          if (!data || typeof data !== "object") continue
          if (event === "meta") {
            turn.conversationId = String(data.conversation_id || "")
            turn.userMessageId = String(data.user_message_id || "")
            annotate({
              type: ORLON_ANNOTATION.turn,
              conversationId: turn.conversationId,
              userMessageId: turn.userMessageId,
              research: data.research === true,
              // The model this turn actually ran on, so its answer can be rated.
              ...(typeof data.model === "string" && data.model
                ? { model: data.model }
                : options.model
                  ? { model: options.model }
                  : {}),
            })
          } else if (event === "activity") {
            const step = track(data)
            if (!step) continue
            if (data.phase === "search") turn.searched = true
            annotate({ type: ORLON_ANNOTATION.activity, step })
          } else if (event === "sources") {
            const sources = (Array.isArray(data.sources) ? data.sources : [])
              .map(sourceOf)
              .filter(Boolean)
              .slice(0, 20)
            if (sources.length)
              annotate({ type: ORLON_ANNOTATION.sources, sources })
          } else if (event === "image") {
            const extracted = extractChatImage(data)
            if (extracted) {
              annotate({
                type: CHAT_IMAGE,
                id: extracted.id,
                src: extracted.src,
                title: extracted.title,
              })
            }
          } else if (event === "images") {
            const list = Array.isArray(data.images) ? data.images : []
            const items = list
              .map((img) => {
                if (!img || typeof img !== "object") return null
                const entry = img as Record<string, unknown>
                const rawUrl = typeof entry.url === "string" ? entry.url : ""
                try {
                  const u = new URL(rawUrl)
                  if (u.protocol !== "https:" && u.protocol !== "http:")
                    return null
                  return {
                    url: u.href,
                    caption:
                      typeof entry.caption === "string"
                        ? entry.caption.slice(0, 160)
                        : typeof entry.title === "string"
                          ? entry.title.slice(0, 160)
                          : "",
                    alt:
                      typeof entry.alt === "string"
                        ? entry.alt.slice(0, 120)
                        : "",
                  }
                } catch {
                  return null
                }
              })
              .filter(Boolean)
              .slice(0, 6)
            if (items.length) {
              const block = `\n\n\`\`\`orlon-ui\n${JSON.stringify({ v: 1, type: "gallery", items })}\n\`\`\`\n`
              turn.text += block
              writer.write(formatDataStreamPart("text", block))
            }
          } else if (event === "delta") {
            if (typeof data.text === "string" && data.text) {
              turn.text += data.text
              writer.write(formatDataStreamPart("text", data.text))
            }
          } else if (event === "done") {
            if (data.searched === true) turn.searched = true
            if (typeof data.content === "string") turn.text = data.content
            const sources = (Array.isArray(data.sources) ? data.sources : [])
              .map(sourceOf)
              .filter(Boolean)
              .slice(0, 20)
            const model3d = extractChatModel3d(data.model3d)
            if (model3d) {
              annotate({
                type: CHAT_MODEL3D,
                id: model3d.id,
                name: model3d.name,
                ...(model3d.partCount !== null ? { partCount: model3d.partCount } : {}),
                ...(model3d.parts ? { parts: model3d.parts } : {}),
              })
            }
            const meter = data.meter as { in?: unknown; out?: unknown } | undefined
            const timings: Record<string, number> = {}
            if (data.timings && typeof data.timings === "object") {
              for (const name of ["authMs", "bodyMs", "conversationMs", "dashboardMs", "catalogMs", "guestPassMs", "lockMs",
                "writeUserMs", "historyMs", "searchMs", "memoryMs", "contextMs", "providerHeadersMs", "providerFirstOutputMs",
                "firstReasoningMs", "firstDeltaMs", "proxy_validate", "proxy_reserve", "proxy_upstream", "proxy_firsttoken"]) {
                const duration = (data.timings as Record<string, unknown>)[name]
                if (typeof duration === "number" && Number.isFinite(duration) && duration >= 0) timings[name] = duration
              }
            }
            turn.done = {
              ...(Object.keys(timings).length ? { timings } : {}),
              ...(typeof meter?.in === "number" && typeof meter.out === "number"
                ? { meter: { in: meter.in, out: meter.out } }
                : {}),
              ...(typeof data.trace === "string" && /^[a-f0-9-]{1,36}$/i.test(data.trace) ? { trace: data.trace } : {}),
              type: ORLON_ANNOTATION.done,
              conversationId: String(data.conversation_id || ""),
              messageId: String(data.message_id || ""),
              searched: data.searched === true,
              ...(sources.length || extraSources.length
                ? {
                    sources: [
                      ...extraSources,
                      ...sources.filter(
                        (s) => s && !extraSources.some((e) => e.url === s.url)
                      ),
                    ].slice(0, 20),
                  }
                : {}),
              ...(typeof data.content === "string"
                ? { content: data.content.slice(0, 200_000) }
                : {}),
              ...(typeof data.free_today_left === "number"
                ? { freeTodayLeft: data.free_today_left }
                : {}),
            }
            if (!holdDone) annotate(turn.done)
          } else if (event === "error") {
            turn.failed = true
            const message =
              typeof data.message === "string" && data.message
                ? data.message.slice(0, 300)
                : "Orlon couldn't finish that answer."
            const code = typeof data.code === "string" ? data.code : ""
            const status = Number.isFinite(Number(data.status))
              ? Number(data.status)
              : 0
            // Keep the backend code so the page can say "you've hit your
            // usage limit" or "sign in" instead of a generic error, but never
            // pass provider text or a credential through.
            const safe = safeUpstreamMessage(message, { status, code })
            writer.write(
              formatDataStreamPart(
                "error",
                code || status
                  ? JSON.stringify({ error: safe, code, status })
                  : safe
              )
            )
          }
        }
        if (!turn.done && !turn.failed && !request.signal.aborted) {
          if (!turn.text.trim()) throw new Error("Interrupted stream")
          // Upstream dropped after streaming tokens: preserve what reached the user cleanly.
          turn.done = {
            type: ORLON_ANNOTATION.done,
            conversationId: turn.conversationId,
            messageId: "",
            searched: turn.searched,
            ...(extraSources.length ? { sources: extraSources.slice(0, 20) } : {}),
            content: turn.text.slice(0, 200_000),
          }
          if (!holdDone) annotate(turn.done)
        }
        return { ...turn, elapsedMs: Date.now() - startedAt }
      }

      let result = await pump(first, true, options.extraSources ?? [])

      // A turn can come back with nothing at all: some routes spend the whole
      // output budget on hidden reasoning and report `finish: length` with no
      // content. Measured live against the default model.
      //
      // The retry is deliberately bounded. It helps a transient empty reply,
      // but it cannot rescue a route that is deterministically out of room: a
      // live test of the same question at low effort on the same route came
      // back empty again after twelve seconds. So a slow empty answer is not
      // retried, because doubling a thirteen-second wait to reach the same
      // error is worse than saying so at once.
      const EMPTY_RETRY_BUDGET_MS = options.emptyRetryBudgetMs ?? 20_000
      const canRetry =
        Boolean(result.done) &&
        !result.failed &&
        !request.signal.aborted &&
        Boolean(result.conversationId) &&
        Boolean(result.userMessageId)
      const empty =
        canRetry &&
        !result.text.trim() &&
        result.elapsedMs <= EMPTY_RETRY_BUDGET_MS
      if (empty) {
        // Nothing came back, so nothing was shown: say what is happening, take
        // the empty turn out of Orlon's copy, then ask again. The truncate
        // keeps the question and the charge single: the retry replaces the
        // first attempt rather than adding a second message to the chat.
        annotate({ type: ORLON_ANNOTATION.activity, step: { id: "retry", phase: "retry", state: "active" } })
        const cut = await webFetch(
          `/api/conversations/${result.conversationId}/truncate`,
          {
            method: "POST",
            headers: headers(cookie),
            body: JSON.stringify({ message_id: result.userMessageId }),
            cache: "no-store",
            signal: request.signal,
          }
        ).catch(() => null)
        const again = cut?.ok
          ? await ask(result.conversationId, undefined, {
              ...baseBody,
              effort: "low",
            }).catch(() => null)
          : null
        if (again?.ok && again.body) {
          annotate({ type: ORLON_ANNOTATION.activity, step: { id: "retry", phase: "retry", state: "completed" } })
          result = await pump(again.body, true, options.extraSources ?? [])
        } else {
          annotate({ type: ORLON_ANNOTATION.activity, step: { id: "retry", phase: "retry", state: "failed" } })
        }
      }

      if (!result.failed && !request.signal.aborted) {
        const imageQuery = extractImageSearchQuery(text)
        const hasRenderedImage =
          /!\[[^\]]*\]\([^)]+\)|```(?:orlon-images|orlon_images|orlon-ui)\b/i.test(
            result.text
          )
        let appendedGallery = ""
        if (imageQuery && !hasRenderedImage) {
          appendedGallery = `\n\n\`\`\`orlon-images\n${JSON.stringify({
            query: imageQuery,
            count: 4,
          })}\n\`\`\`\n`
          writer.write(formatDataStreamPart("text", appendedGallery))
        }
        if (result.done) {
          const finalContent =
            typeof result.done.content === "string" && appendedGallery
              ? `${result.done.content}${appendedGallery}`.slice(0, 200_000)
              : result.done.content
          annotate({
            ...result.done,
            ...(finalContent !== undefined ? { content: finalContent } : {}),
          })
        }
        writer.write(
          formatDataStreamPart("finish_message", {
            finishReason: "stop",
            // Usage is attached to the completed turn when supplied by the worker.
          })
        )
      }
    },
    onError: () =>
      JSON.stringify({
        error: "Orlon couldn't finish that answer. Try again.",
        code: "stream_failed",
        status: 502,
      }),
  })
  return { type: "response", response }
}

async function errorOf(upstream: Response) {
  const data = (await upstream.json().catch(() => null)) as {
    code?: string
    error?: { message?: string; code?: string } | string
  } | null
  const error =
    typeof data?.error === "object" ? data.error : { message: data?.error }
  const code =
    typeof data?.code === "string"
      ? data.code
      : typeof error?.code === "string"
        ? error.code
        : undefined
  return {
    // The worker may forward a provider payload. Only a message written for the
    // person survives; everything else becomes a status-appropriate sentence,
    // so no credential or provider internal reaches the browser.
    message: safeUpstreamMessage(error?.message, {
      status: upstream.status,
      code,
    }),
    status: upstream.status || 502,
    code,
  }
}

/**
 * Drop a turn the main route started but never answered, so Orlon's saved
 * copy of the conversation has no question left hanging. Used when the
 * first-words hedge answered from the backup instead. Best effort.
 */
export async function trimAbandonedTurn(
  request: Request,
  conversationId: string,
  userMessageId: string
) {
  const ID = /^[0-9a-z-]{8,64}$/i
  if (!ID.test(conversationId) || !ID.test(userMessageId)) return
  const identity = cookies(request)
  // A first visit has no device yet; there is no saved copy to tidy.
  if (identity.fresh) return
  await webFetch(`/api/conversations/${conversationId}/truncate`, {
    method: "POST",
    headers: headers(identity.header),
    body: JSON.stringify({ message_id: userMessageId }),
    cache: "no-store",
  }).catch(() => null)
}
