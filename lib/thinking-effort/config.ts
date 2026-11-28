import type { JSONValue } from "ai"

// Thinking effort: one level (low | medium | high) that the user picks in the
// model selector. Pure module so the chat route and the UI share one contract.

export const THINKING_EFFORTS = ["low", "medium", "high"] as const
export type ThinkingEffort = (typeof THINKING_EFFORTS)[number]

export const DEFAULT_THINKING_EFFORT: ThinkingEffort = "medium"

export const THINKING_EFFORT_LABELS: Record<ThinkingEffort, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
}

export const THINKING_EFFORT_DESCRIPTIONS: Record<ThinkingEffort, string> = {
  low: "Quick answers with light reasoning.",
  medium: "Balanced reasoning for most questions.",
  high: "Deepest reasoning for hard problems. Slower, uses more allowance.",
}

export function parseThinkingEffort(value: unknown): ThinkingEffort | null {
  return THINKING_EFFORTS.find((effort) => effort === value) ?? null
}

type ThinkingCapableModel = {
  id?: string
  reasoning?: boolean
  automatic?: boolean
  providerId?: string
  apiSdk?: unknown
}

// Local models that accept an extended-thinking token budget. The `reasoning`
// flag in the model catalog is display-only and is not reliable enough to send
// thinking parameters on, so only verified model families are listed here.
const LOCAL_THINKING: Array<{
  providerId: string
  pattern: RegExp
  budgets: Record<ThinkingEffort, number>
}> = [
  {
    // Anthropic requires budgetTokens < max_tokens.
    providerId: "anthropic",
    pattern: /^claude-(3-7-sonnet|4-)/,
    budgets: { low: 1024, medium: 4096, high: 12000 },
  },
  {
    providerId: "google",
    pattern: /^gemini-2\.5/,
    budgets: { low: 1024, medium: 8192, high: 24576 },
  },
]

function localBudget(
  model: ThinkingCapableModel,
  effort: ThinkingEffort
): number | undefined {
  const entry = LOCAL_THINKING.find(
    (candidate) =>
      candidate.providerId === model.providerId &&
      candidate.pattern.test(model.id ?? "")
  )
  return entry?.budgets[effort]
}

// Orlon models have no local SDK and are adjusted by the Orlon proxy, which
// forwards the level to reasoning models. Local models are only adjustable
// where we know the SDK's per-request thinking option (see above).
export function supportsThinkingEffort(model?: ThinkingCapableModel): boolean {
  if (!model) return false
  if (!model.apiSdk) return Boolean(model.reasoning || model.automatic)
  return Boolean(model.reasoning) && localBudget(model, "medium") !== undefined
}

export type LocalThinkingOptions = {
  providerOptions?: Record<string, Record<string, JSONValue>>
  maxTokens?: number
}

// Per-request SDK options for a local model. Returns {} when the model has no
// adjustable thinking, so unsupported parameters are never sent.
export function localThinkingOptions(
  model: ThinkingCapableModel | undefined,
  effort: ThinkingEffort | null
): LocalThinkingOptions {
  if (!model || !effort || !model.reasoning) return {}
  const budget = localBudget(model, effort)
  if (budget === undefined) return {}

  if (model.providerId === "anthropic") {
    return {
      providerOptions: {
        anthropic: { thinking: { type: "enabled", budgetTokens: budget } },
      },
      // Leave room for the answer after the thinking budget.
      maxTokens: budget + 4096,
    }
  }

  return {
    providerOptions: {
      google: { thinkingConfig: { thinkingBudget: budget } },
    },
  }
}

// Fields the Orlon proxy reads: quark_effort meters the allowance and
// reasoning.effort is forwarded upstream for reasoning models.
export function orlonThinkingFields(effort: ThinkingEffort) {
  return { quark_effort: effort, reasoning: { effort } }
}
