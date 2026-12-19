/**
 * The private Orlon web pipeline lives behind a service binding. When that
 * binding is absent (local builds), unreachable, or returning a transient
 * gateway/upstream failure, the public chat API is a safe reduced-capability
 * fallback. Plan, permission, guest and usage failures must never be bypassed
 * this way.
 */
export function shouldUseDirectChat(result: {
  type: string
  status?: number
  code?: string
}) {
  if (result.type !== "error") return false
  if (
    result.status !== 404 &&
    result.status !== 502 &&
    result.status !== 503 &&
    result.status !== 504
  ) {
    return false
  }
  const code = result.code || ""
  return !code || code === "unreachable" || code === "fetch_failed"
}

export type AutoFallbackCandidate = {
  id: string
  free?: boolean
  vision?: boolean
  inputCost?: number
  outputCost?: number
}

/**
 * When Auto ("orlon/auto") returns model_not_allowed because no proxy model is
 * eligible for the caller's plan (e.g. free/guest when all free models live on
 * MartLLM), pick the cheapest compatible free approved model to retry with.
 */
export function pickAutoFallbackModel<T extends AutoFallbackCandidate>(
  candidates: readonly T[],
  options: { hasImageAttachment?: boolean } = {}
): T | null {
  const compatible = candidates.filter(
    (m) =>
      m.free === true &&
      (m.id.startsWith("martllm:") || m.id.startsWith("tokenrouter:")) &&
      (!options.hasImageAttachment || m.vision === true)
  )
  if (!compatible.length) return null
  return (
    [...compatible].sort((a, b) => {
      const costA = (a.inputCost ?? 0) + (a.outputCost ?? 0)
      const costB = (b.inputCost ?? 0) + (b.outputCost ?? 0)
      if (costA !== costB) return costA - costB
      return a.id.localeCompare(b.id)
    })[0] ?? null
  )
}
