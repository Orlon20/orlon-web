import type { ModelConfig } from "@/lib/models/types"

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
        (model.modelFamily?.toLowerCase().includes(query) ?? false)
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
