/**
 * The first-words backup on Cloudflare Workers AI, called straight from the
 * app through its AI binding.
 *
 * The main reply and the older backup both went through quark-proxy, so when
 * that service was slow both stalled together (a live turn took 7s). This
 * path skips it. It runs only as a hedge for a stalled plain chat turn on
 * Auto, after the main request was already sent and accepted for checking.
 *
 * Trade-off, accepted on purpose: quark-proxy does not meter these backup
 * replies. Output is capped to keep that narrow.
 */
import { formatDataStreamPart } from "ai"

/** GLM 4.7 Flash: fast, open to every account, separate from Auto's routes. */
export const WORKERS_AI_BACKUP_MODEL = "@cf/zai-org/glm-4.7-flash"
/** The catalog id of the same model, so the reply byline can name it. */
export const WORKERS_AI_BACKUP_CATALOG_ID = `cloudflare/${WORKERS_AI_BACKUP_MODEL}`
const MAX_TOKENS = 2048
const HISTORY_TURNS = 12

type ChatMessage = { role: "system" | "user" | "assistant"; content: string }
type IncomingMessage = { role: string; content: unknown }

const SYSTEM =
  "You are Orlon, a helpful assistant. Answer the latest message directly and clearly, in the person's language. Use Markdown when it helps (short headings, lists, code blocks); keep simple answers short."

/** Text of a chat message, ignoring images and other parts. */
function textOf(content: unknown): string {
  if (typeof content === "string") return content
  if (Array.isArray(content))
    return content
      .map((part) =>
        part && typeof part === "object" && (part as { type?: string }).type === "text"
          ? String((part as { text?: unknown }).text ?? "")
          : ""
      )
      .join("")
  return ""
}

/** The recent conversation as plain text turns, with Orlon's short brief. */
export function backupMessages(
  messages: readonly IncomingMessage[],
  instructions?: string | null
): ChatMessage[] {
  const turns = messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({ role: m.role as "user" | "assistant", content: textOf(m.content).trim() }))
    .filter((m) => m.content)
    .slice(-HISTORY_TURNS)
  const brief = instructions?.trim()
    ? `${SYSTEM}\n\nThe person's standing instructions:\n${instructions.trim().slice(0, 4000)}`
    : SYSTEM
  return [{ role: "system", content: brief }, ...turns]
}

/** One Workers AI SSE line → its text, or null (both of its stream shapes). */
export function textFromWorkersLine(line: string): string | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith("data:")) return null
  const data = trimmed.slice(5).trim()
  if (!data || data === "[DONE]") return null
  try {
    const json = JSON.parse(data) as {
      response?: unknown
      choices?: { delta?: { content?: unknown } }[]
    }
    const delta = json.choices?.[0]?.delta?.content
    if (typeof delta === "string" && delta) return delta
    if (typeof json.response === "string" && json.response) return json.response
  } catch {
    /* a partial or non-JSON line */
  }
  return null
}

/**
 * Workers AI's SSE stream as an AI SDK data stream: the turn annotation (so
 * the byline names the model), text parts, then a finish part.
 */
export function workersAiDataStream(
  source: ReadableStream<Uint8Array>
): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  let buffer = ""
  let started = false
  const head = () =>
    formatDataStreamPart("message_annotations", [
      { type: "orlon-turn", model: WORKERS_AI_BACKUP_CATALOG_ID, backup: true },
    ])
  return source.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true })
        const lines = buffer.split("\n")
        buffer = lines.pop() ?? ""
        for (const line of lines) {
          const text = textFromWorkersLine(line)
          if (!text) continue
          if (!started) {
            started = true
            controller.enqueue(encoder.encode(head()))
          }
          controller.enqueue(encoder.encode(formatDataStreamPart("text", text)))
        }
      },
      flush(controller) {
        const text = buffer ? textFromWorkersLine(buffer) : null
        if (text) {
          if (!started) controller.enqueue(encoder.encode(head()))
          controller.enqueue(encoder.encode(formatDataStreamPart("text", text)))
        }
        controller.enqueue(
          encoder.encode(formatDataStreamPart("finish_message", { finishReason: "stop" }))
        )
      },
    })
  )
}

type AiBinding = { run: (model: string, input: unknown) => Promise<unknown> }

async function aiBinding(): Promise<AiBinding | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare")
    // The async form also works in development, where the sync one has no env.
    const env = (await getCloudflareContext({ async: true }))?.env as { AI?: AiBinding } | undefined
    return env?.AI && typeof env.AI.run === "function" ? env.AI : null
  } catch {
    return null
  }
}

/** Starts the backup reply, or null when Workers AI is unavailable here. */
export async function workersAiBackup({
  messages,
  instructions,
  signal,
}: {
  messages: readonly IncomingMessage[]
  instructions?: string | null
  signal?: AbortSignal
}): Promise<Response | null> {
  const ai = await aiBinding()
  if (!ai) return null
  try {
    const stream = await ai.run(
      WORKERS_AI_BACKUP_MODEL,
      {
        messages: backupMessages(messages, instructions),
        max_tokens: MAX_TOKENS,
        stream: true,
        // Thinking models deliberate before their first word; a backup exists
        // to answer at once.
        chat_template_kwargs: { enable_thinking: false },
      }
    )
    if (!(stream instanceof ReadableStream)) return null
    // AI.run takes plain data only, so a cancelled reply stops its stream.
    const source = stream as ReadableStream<Uint8Array>
    if (signal?.aborted) {
      void source.cancel().catch(() => {})
      return null
    }
    signal?.addEventListener("abort", () => void source.cancel().catch(() => {}), { once: true })
    return new Response(workersAiDataStream(source), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Vercel-AI-Data-Stream": "v1",
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("workers-ai backup:", error instanceof Error ? error.message : String(error))
    return null
  }
}
