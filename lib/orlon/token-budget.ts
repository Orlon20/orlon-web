/** Rough text estimate, not a provider tokenizer or billing measurement. */
export function estimateTextTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

/** Opt-in, content-free diagnostics. Never pass prompts, identifiers or secrets. */
export function logTokenBudget(
  route: string,
  metrics: Record<string, number | string | boolean | null>
): void {
  if (process.env.ORLON_TOKEN_DIAGNOSTICS !== "1") return
  console.info(JSON.stringify({ t: "token-budget", route, ...metrics }))
}
