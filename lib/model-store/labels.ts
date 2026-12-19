import type { ModelConfig } from "@/lib/models/types"

export type RememberedModelLabel = Pick<
  ModelConfig,
  "id" | "name" | "icon" | "iconUrl"
>

export const MODEL_LABEL_STORAGE_KEY = "orlon:model-label"

/** Remember the picker label per chat as well as globally, so a reload of a
 *  saved conversation never paints another chat's model first. */
export function modelLabelKey(chatId?: string | null): string {
  return chatId ? `${MODEL_LABEL_STORAGE_KEY}:${chatId}` : MODEL_LABEL_STORAGE_KEY
}

export function parseRememberedModelLabel(
  raw: string | null,
  retired: ReadonlySet<string>
): RememberedModelLabel | null {
  try {
    const saved = JSON.parse(raw || "null")
    if (
      !saved ||
      typeof saved !== "object" ||
      typeof saved.id !== "string" ||
      typeof saved.name !== "string" ||
      retired.has(saved.id)
    ) {
      return null
    }
    return saved as RememberedModelLabel
  } catch {
    return null
  }
}

/**
 * The label the picker trigger should show.
 *
 * While a saved chat is still loading, `selectedModelId` is only the default
 * fallback; showing its live catalog entry makes the default flash before the
 * chat's own model arrives. During that window use only the label remembered
 * for that chat (or nothing, so the calm loading placeholder stays).
 */
export function modelSelectorLabel({
  pending,
  liveModel,
  rememberedForSelection,
  chatRemembered,
}: {
  pending: boolean
  liveModel: ModelConfig | undefined
  rememberedForSelection: RememberedModelLabel | null
  chatRemembered: RememberedModelLabel | null
}): RememberedModelLabel | null {
  if (pending) return chatRemembered
  return liveModel ?? rememberedForSelection
}
