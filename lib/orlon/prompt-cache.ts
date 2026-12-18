import { isMartLLMChatRequest, withMartLLMBackups } from "@/lib/martllm-backups"
import { withMartLLMMaxPrice } from "@/lib/orlon/chat-price"
/**
 * Prefix-caching breakpoints for OpenAI-compatible gateways (MartLLM / GPU Router).
 *
 * Explicit ephemeral `cache_control` breakpoints give 60%–90% input token cost
 * reductions on Claude and Qwen models across multi-turn chats and agentic tool
 * loops without changing model behavior or output quality.
 */

const CACHEABLE_MODEL_RE =
  /(?:^|\/)(?:anthropic\/|claude[-_]|qwen[-_23]|alibaba\/qwen)/i

export function supportsGatewayCacheControl(modelId: string): boolean {
  return CACHEABLE_MODEL_RE.test(modelId.trim())
}

function hasExistingCacheControl(payload: Record<string, unknown>): boolean {
  if (Array.isArray(payload.tools)) {
    for (const tool of payload.tools) {
      if (tool && typeof tool === "object" && "cache_control" in tool) {
        return true
      }
    }
  }
  if (Array.isArray(payload.messages)) {
    for (const msg of payload.messages) {
      if (!msg || typeof msg !== "object") continue
      const record = msg as Record<string, unknown>
      if ("cache_control" in record) return true
      if (Array.isArray(record.content)) {
        for (const part of record.content) {
          if (part && typeof part === "object" && "cache_control" in part) {
            return true
          }
        }
      }
    }
  }
  return false
}

function tagMessageCacheControl(
  msg: unknown,
  minChars = 1
): { tagged: boolean; value: unknown } {
  if (!msg || typeof msg !== "object") return { tagged: false, value: msg }
  const record = msg as Record<string, unknown>
  if (typeof record.content === "string") {
    if (record.content.trim().length < minChars) {
      return { tagged: false, value: msg }
    }
    return {
      tagged: true,
      value: {
        ...record,
        content: [
          {
            type: "text",
            text: record.content,
            cache_control: { type: "ephemeral" },
          },
        ],
      },
    }
  }
  if (Array.isArray(record.content) && record.content.length > 0) {
    const next = [...record.content]
    for (let i = next.length - 1; i >= 0; i--) {
      const part = next[i]
      if (
        part &&
        typeof part === "object" &&
        (part as { type?: unknown }).type === "text" &&
        typeof (part as { text?: unknown }).text === "string" &&
        (part as { text: string }).text.trim().length >= minChars
      ) {
        next[i] = { ...part, cache_control: { type: "ephemeral" } }
        return { tagged: true, value: { ...record, content: next } }
      }
    }
  }
  return { tagged: false, value: msg }
}

/**
 * Adds stable ephemeral prompt-cache breakpoints to tools and leading
 * system instructions for Claude and Qwen gateway models.
 * Preserves existing breakpoints untouched when the caller already set them.
 */
export function injectGatewayCacheControl(
  payload: Record<string, unknown>,
  modelId: string
): Record<string, unknown> {
  if (!supportsGatewayCacheControl(modelId)) return payload
  if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
    return payload
  }
  if (hasExistingCacheControl(payload)) return payload

  const next: Record<string, unknown> = { ...payload }
  const msgs = [...payload.messages]

  // 1. Cache the static tool schema block (if present).
  if (Array.isArray(next.tools) && next.tools.length > 0) {
    const tools = [...next.tools]
    const last = tools[tools.length - 1]
    if (last && typeof last === "object") {
      tools[tools.length - 1] = { ...last, cache_control: { type: "ephemeral" } }
      next.tools = tools
    }
  }

  // Cache after all leading system instructions without moving markers on later turns.
  const end = msgs.findIndex((message) => message?.role !== "system")
  for (let i = (end === -1 ? msgs.length : end) - 1; i >= 0; i--) {
    const marked = tagMessageCacheControl(msgs[i])
    if (!marked.tagged) continue
    msgs[i] = marked.value
    next.messages = msgs
    break
  }
  // Keep one rolling cache anchor for providers that require explicit breakpoints. The anchor is
  // a cache hint, not prompt content; the earlier text and static breakpoint never change.
  for (let i = msgs.length - 1; i >= 0; i--) {
    const message = msgs[i]
    if (message?.role === "system") break
    const marked = tagMessageCacheControl(message)
    if (!marked.tagged) continue
    msgs[i] = marked.value
    next.messages = msgs
    break
  }
  return next
}

/**
 * Custom `fetch` wrapper for `@ai-sdk/openai-compatible` providers (MartLLM,
 * GPU Router) that injects gateway prompt-cache breakpoints on chat completions.
 */
export const gatewayCachedFetch: typeof fetch = async (input, init) => {
  if (init?.body && typeof init.body === "string") {
    try {
      const parsed = JSON.parse(init.body) as Record<string, unknown>
      const modelId = typeof parsed?.model === "string" ? parsed.model : ""
      const cached = modelId && supportsGatewayCacheControl(modelId) ? injectGatewayCacheControl(parsed, modelId) : parsed
      // MartLLM chat requests carry backup models so a model nobody sells cheaply enough right now still answers.
      const updated = isMartLLMChatRequest(input) ? withMartLLMMaxPrice(withMartLLMBackups(cached)) : cached
      if (updated !== parsed) {
        return fetch(input, { ...init, body: JSON.stringify(updated) })
      }
    } catch {
      // Fall through to unmodified fetch on non-JSON bodies.
    }
  }
  return fetch(input, init)
}
