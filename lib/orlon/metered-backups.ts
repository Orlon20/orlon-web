import type { GatewayApprovedModel } from "@/lib/admin/gateway-model-store"
import { withinChatPrice } from "@/lib/orlon/chat-price"

const TIER_RANK: Record<string, number> = { free: 0, go: 1, plus: 2, pro: 3 }
const MAX_BACKUPS = 4

function requestHasImage(messages: unknown): boolean {
  if (!Array.isArray(messages)) return false
  return messages.some((message) => {
    if (!message || typeof message !== "object") return false
    const content = (message as Record<string, unknown>).content
    return Array.isArray(content) && content.some((part) =>
      part && typeof part === "object" &&
      (part as Record<string, unknown>).type === "image_url"
    )
  })
}

/**
 * Approved models MartLLM may fall back to when the selected model has no
 * seller within the platform key's price rules right now. Backups must need no
 * higher plan than the selected model, fit the same hard price rails, and cost
 * no more than it, so metering at the selected model's rate never undercharges.
 */
export function meteredBackupCatalogIds(
  approved: readonly GatewayApprovedModel[],
  removed: readonly string[],
  primary: Pick<GatewayApprovedModel, "id" | "catalogId" | "tier" | "inputUsd" | "outputUsd">,
  messages: unknown
): string[] {
  const primaryRank = TIER_RANK[primary.tier]
  if (primaryRank === undefined) return []
  if (typeof primary.inputUsd !== "number" || typeof primary.outputUsd !== "number") return []
  const primaryInput = primary.inputUsd
  const primaryOutput = primary.outputUsd
  const removedSet = new Set(removed)
  const needsVision = requestHasImage(messages)
  const seen = new Set<string>([primary.catalogId, primary.id])
  return approved
    .filter((row) => {
      if (!row.id.startsWith("martllm:")) return false
      if (row.id !== `martllm:${row.catalogId}`) return false
      if (seen.has(row.id) || removedSet.has(row.id)) return false
      const rank = TIER_RANK[row.tier]
      if (rank === undefined || rank > primaryRank) return false
      if (!withinChatPrice(row.inputUsd, row.outputUsd)) return false
      if (typeof row.inputUsd !== "number" || typeof row.outputUsd !== "number") return false
      if (row.inputUsd > primaryInput || row.outputUsd > primaryOutput) return false
      if (needsVision && row.vision !== true) return false
      return true
    })
    .sort((a, b) => {
      const cost = (row: GatewayApprovedModel) =>
        (row.inputUsd ?? 0) + 3 * (row.outputUsd ?? 0)
      const diff = cost(a) - cost(b)
      return diff !== 0 ? diff : a.catalogId.localeCompare(b.catalogId)
    })
    .filter((row) => {
      if (seen.has(row.catalogId)) return false
      seen.add(row.catalogId)
      return true
    })
    .slice(0, MAX_BACKUPS)
    .map((row) => row.catalogId)
}
