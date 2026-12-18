const CHAT_MAX_PRICE = { prompt: 2.5, completion: 10 }

/** Metered MartLLM Chat accepts positive USD prices per million tokens within these rails. */
export function withinChatPrice(input: unknown, output: unknown): boolean {
  return typeof input === "number" && input > 0 && input <= CHAT_MAX_PRICE.prompt &&
    typeof output === "number" && output > 0 && output <= CHAT_MAX_PRICE.completion
}

function caps(value: unknown): Partial<typeof CHAT_MAX_PRICE> {
  if (!value || typeof value !== "object") return {}
  const { prompt, completion } = value as Record<string, unknown>
  const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0
  return { ...(valid(prompt) && { prompt }), ...(valid(completion) && { completion }) }
}

/** Server-owned hard ceiling. Neither model overrides nor callers can loosen the tier or global cap. */
export function withMartLLMMaxPrice<T extends Record<string, unknown>>(body: T, tier?: string): T {
  let config: { tiers?: Record<string, unknown>; models?: Record<string, unknown> } | undefined
  try { config = JSON.parse(process.env.MARTLLM_CHAT_MAX_PRICE ?? "null") ?? undefined } catch { /* use hard defaults */ }
  const provider = body.provider && typeof body.provider === "object" && !Array.isArray(body.provider)
    ? body.provider as Record<string, unknown> : {}
  const caller = caps(provider.max_price)
  const tierCap = caps(tier === undefined ? undefined : config?.tiers?.[tier])
  // The request has one cap across all candidates: honor the tightest configured model limit.
  const modelIds = [body.model, ...(Array.isArray(body.models) ? body.models : [])]
  const limits = [caller, tierCap, ...modelIds.map((id) => caps(typeof id === "string" ? config?.models?.[id] : undefined))]
  return { ...body, provider: { ...provider, max_price: {
    prompt: Math.min(CHAT_MAX_PRICE.prompt, ...limits.map((limit) => limit.prompt ?? Infinity)),
    completion: Math.min(CHAT_MAX_PRICE.completion, ...limits.map((limit) => limit.completion ?? Infinity)),
  } } }
}
