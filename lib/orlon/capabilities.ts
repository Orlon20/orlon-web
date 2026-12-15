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

const PRIOR_UI_FENCE_RE =
  /```(?:orlon-ui|orlon-images|adaptive-ui|intelligent-ui|smart-ui|interactive-ui|adaptive)\b[\s\S]*?```/g

const COMPLEXITY_HISTORY_CAP: Record<"low" | "medium" | "high", number> = {
  low: 12_000,
  medium: 24_000,
  high: 40_000,
}

/**
 * Normalizes conversation messages to fit the target model's context window
 * and multimodal capabilities without throwing provider errors, while keeping
 * multi-turn token usage lean (stripping historical base64 attachments and
 * verbose prior widget markup).
 */
export function prepareModelMessages<
  T extends ContextMessage & {
    experimental_attachments?: Array<{ contentType?: string; name?: string }>
  },
>(
  messages: T[],
  capabilities: NormalizedCapabilities,
  complexity?: "low" | "medium" | "high"
): T[] {
  // Reserve ~28% of the window for system instructions + generated output,
  // and scale general chat history by turn complexity so simple follow-ups
  // don't drag 48k tokens of ancient history.
  const complexityCap = complexity ? COMPLEXITY_HISTORY_CAP[complexity] : 40_000
  const historyBudget = Math.min(
    complexityCap,
    Math.max(2048, Math.floor(capabilities.contextWindow * 0.72))
  )
  const budgeted = budgetMessages(messages, historyBudget)

  const lastUserIdx = budgeted.reduce(
    (last, msg, idx) => (msg.role === "user" ? idx : last),
    -1
  )

  return budgeted.map((msg, idx) => {
    // Strip verbose prior generated widget/gallery markup from older assistant turns.
    if (msg.role === "assistant" && idx < budgeted.length - 1 && typeof msg.content === "string") {
      if (PRIOR_UI_FENCE_RE.test(msg.content)) {
        PRIOR_UI_FENCE_RE.lastIndex = 0
        const stripped = msg.content
          .replace(PRIOR_UI_FENCE_RE, "")
          .replace(/\n{3,}/g, "\n\n")
          .trim()
        return {
          ...msg,
          content: stripped || "[rendered interactive view]",
        }
      }
      return msg
    }

    if (msg.role !== "user") return msg

    const isLatestUser = idx === lastUserIdx
    const hasAtts =
      Array.isArray(msg.experimental_attachments) &&
      msg.experimental_attachments.length > 0
    const hasImg = hasImageAttachment(msg)

    // Strip historical attachments/images from older user turns so multi-MB
    // base64 payloads are not re-billed on every subsequent turn.
    if (!isLatestUser && (hasAtts || hasImg)) {
      const names = (msg.experimental_attachments ?? [])
        .map((a) => a?.name)
        .filter((n): n is string => typeof n === "string" && Boolean(n.trim()))
      const label = names.length
        ? `[Earlier attachment${names.length > 1 ? "s" : ""}: ${names.slice(0, 4).join(", ")}]`
        : "[Earlier attachment]"
      const baseText = extractMessageText(msg)
      return {
        ...msg,
        content: baseText ? `${baseText}\n\n${label}` : label,
        experimental_attachments: undefined,
      }
    }

    // For non-vision models on the latest turn, strip unsupported images cleanly.
    if (!capabilities.vision && hasImg) {
      const baseText = extractMessageText(msg)
      const notice =
        "\n\n[Note: An image was attached, but the selected model does not support visual input. State clearly that you cannot view images and suggest switching to a vision-capable model.]"
      return {
        ...msg,
        content: `${baseText}${notice}`.trim(),
        experimental_attachments: msg.experimental_attachments?.filter(
          (a) => !a?.contentType?.startsWith("image/")
        ),
      }
    }

    return msg
  })
}
