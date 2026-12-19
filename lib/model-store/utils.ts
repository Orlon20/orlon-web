import type { ModelConfig } from "@/lib/models/types"
import { companyLabelForModel } from "@/lib/orlon/provider-label"

/**
 * Filter and order models for the selector. Search matches both the model and
 * its provider so "google" finds every Google model, while Orlon Auto stays at
 * the top of the catalog.
 */
export function filterAndSortModels(
  models: ModelConfig[],
  favoriteModels: string[],
  searchQuery: string,
  isModelHidden: (modelId: string) => boolean
): ModelConfig[] {
  const query = searchQuery.trim().toLowerCase()
  const validFavorites = (favoriteModels || []).filter((id) =>
    models.some((model) => model.id === id)
  )

  return models
    .filter((model) => !isModelHidden(model.id))
    .filter((model) => {
      if (!query) return true

      return (
        model.name.toLowerCase().includes(query) ||
        model.provider.toLowerCase().includes(query) ||
        model.id.toLowerCase().includes(query) ||
        (model.modelFamily?.toLowerCase().includes(query) ?? false) ||
        (Boolean(model.promo) && query.includes("promo"))
      )
    })
    .sort((a, b) => {
      const aAutomatic = a.automatic || a.id === "orlon/auto"
      const bAutomatic = b.automatic || b.id === "orlon/auto"
      if (aAutomatic !== bAutomatic) return aAutomatic ? -1 : 1

      const aFavorite = validFavorites.indexOf(a.id)
      const bFavorite = validFavorites.indexOf(b.id)
      if (aFavorite !== bFavorite) {
        if (aFavorite === -1) return 1
        if (bFavorite === -1) return -1
        return aFavorite - bFavorite
      }

      return 0
    })
}

export type ModelProviderGroup = {
  provider: string
  models: ModelConfig[]
}

export const PROMOTIONS_GROUP = "Promotions"

/**
 * Group models for the model selector. Promotional models get their own
 * leading group so they stand out and are not repeated under their provider.
 */
export function groupModelsByProvider(
  models: ModelConfig[]
): ModelProviderGroup[] {
  const promotions = models.filter((model) => Boolean(model.promo))
  const providerModels = new Map<string, ModelConfig[]>()

  for (const model of models) {
    if (model.promo) continue
    const provider = companyLabelForModel(model)
    const existing = providerModels.get(provider)
    if (existing) {
      existing.push(model)
    } else {
      providerModels.set(provider, [model])
    }
  }

  const groups = Array.from(providerModels.entries())
    .sort(([a], [b]) => {
      if (a.toLowerCase() === "orlon") return -1
      if (b.toLowerCase() === "orlon") return 1
      return a.localeCompare(b, undefined, { sensitivity: "base" })
    })
    .map(([provider, groupModels]) => ({
      provider,
      models: groupModels,
    }))

  if (promotions.length > 0) {
    groups.unshift({ provider: PROMOTIONS_GROUP, models: promotions })
  }

  return groups
}
