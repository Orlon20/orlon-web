/**
 * Backup models MartLLM tries, in order, when nobody sells the requested model within the key's price rules right
 * now (`400 max_price_exceeded` / `503 no_available_provider`). Without them a busy or pricey model simply fails;
 * with them the reply comes from the next model that can serve it, and the reply's `model` field names that model.
 * All four take tools; the first two also read images, so requests with attachments keep working.
 * See https://martllm.com/docs/models-and-routing: at most 5 models in `model` and `models` together.
 */
export const MARTLLM_BACKUP_MODELS = [
  "qwen/qwen3.7-flash",
  "google/gemini-3.8-flash",
  "deepseek/deepseek-v4.1-flash-1017",
  "minimax/minimax-m3",
] as const

/** Adds `models` backups to a chat-completions body, unless the caller already chose its own list. */
export function withMartLLMBackups<T extends Record<string, unknown>>(body: T): T {
  if (typeof body.model !== "string" || Array.isArray(body.models)) return body
  const primary = body.model
  return { ...body, models: MARTLLM_BACKUP_MODELS.filter((id) => id !== primary).slice(0, 4) }
}

/** True for a MartLLM chat-completions URL; other gateways and endpoints don't read `models`. */
export function isMartLLMChatRequest(input: RequestInfo | URL) {
  const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
  const url = URL.parse(href)
  return url?.hostname === "api.martllm.com" && url.pathname.endsWith("/chat/completions")
}
