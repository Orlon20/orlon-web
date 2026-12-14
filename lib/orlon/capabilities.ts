/**
 * Model-agnostic capability normalization and request preparation.
 *
 * Ensures Orlon never assumes capabilities a provider lacks (vision, reasoning,
 * web search, large context windows) and compacts history consistently across
 * Orlon worker, direct fallback, and BYOK providers.
 */
import type { ModelConfig } from "@/lib/models/types"
import { budgetMessages, extractMessageText, type ContextMessage } from "./context"
import type { EffortLevel } from "./intent"

export type NormalizedCapabilities = {
  vision: boolean
  reasoning: boolean
  webSearch: boolean
  tools: boolean
  contextWindow: number
}

export function normalizeCapabilities(
  modelConfig?: Partial<ModelConfig> | null
): NormalizedCapabilities {
  return {
    vision: modelConfig?.vision === true,
    reasoning: modelConfig?.reasoning === true,
    webSearch: modelConfig?.webSearch === true,
    tools: modelConfig?.tools === true,
    contextWindow:
      typeof modelConfig?.contextWindow === "number" &&
      Number.isFinite(modelConfig.contextWindow) &&
      modelConfig.contextWindow > 1000
        ? modelConfig.contextWindow
        : 32_000,
  }
}

export function effectiveEffort(
  requested: string | undefined,
  recommended: EffortLevel,
  capabilities: NormalizedCapabilities
): EffortLevel | undefined {
  if (!capabilities.reasoning) return undefined
  if (requested === "low" || requested === "medium" || requested === "high") {
    return requested
  }
  return recommended
}

function hasImageAttachment(msg: ContextMessage & {
  experimental_attachments?: Array<{ contentType?: string }>
}): boolean {
  if (
    Array.isArray(msg.experimental_attachments) &&
    msg.experimental_attachments.some((a) => a?.contentType?.startsWith("image/"))
  ) {
    return true
  }
  if (
    Array.isArray(msg.content) &&
    msg.content.some(
      (p) =>
        p &&
        typeof p === "object" &&
        "type" in p &&
        (p as { type?: unknown }).type === "image_url"
    )
  ) {
    return true
  }
  return false
}

/**
 * Normalizes conversation messages to fit the target model's context window
 * and multimodal capabilities without throwing provider errors.
 */
export function prepareModelMessages<
  T extends ContextMessage & {
    experimental_attachments?: Array<{ contentType?: string; name?: string }>
  },
>(messages: T[], capabilities: NormalizedCapabilities): T[] {
  // Reserve ~28% of the window for system instructions + generated output,
  // and cap general chat history at 48k tokens so 1M-context routes stay lean.
  const historyBudget = Math.min(
    48_000,
    Math.max(2048, Math.floor(capabilities.contextWindow * 0.72))
  )
  const budgeted = budgetMessages(messages, historyBudget)

  if (capabilities.vision) return budgeted

  // Strip unsupported image inputs cleanly and tell the model honestly.
  return budgeted.map((msg, idx) => {
    if (msg.role !== "user" || !hasImageAttachment(msg)) return msg
    const isLatest = idx === budgeted.length - 1
    const baseText = extractMessageText(msg)
    const notice = isLatest
      ? "\n\n[Note: An image was attached, but the selected model does not support visual input. State clearly that you cannot view images and suggest switching to a vision-capable model.]"
      : "\n\n[Earlier image attachment omitted: selected model has no vision support.]"

    const cleanedContent = Array.isArray(msg.content)
      ? `${baseText}${notice}`.trim()
      : `${baseText}${notice}`.trim()

    return {
      ...msg,
      content: cleanedContent,
      experimental_attachments: msg.experimental_attachments?.filter(
        (a) => !a?.contentType?.startsWith("image/")
      ),
    }
  })
}
