"use client"

import { SETTINGS_CARD } from "../account/shared"
import { ModelIcon } from "@/components/common/model-icon"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { useModel } from "@/lib/model-store/provider"
import type { ModelConfig } from "@/lib/models/types"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { cleanModelDisplayName, companyLabelForModel } from "@/lib/orlon/provider-label"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import {
  CaretDownIcon,
  CaretUpIcon,
  DotsSixVerticalIcon,
  MinusIcon,
  PlusIcon,
  StarIcon,
} from "@phosphor-icons/react"
import { AnimatePresence, motion, Reorder } from "motion/react"
import { useMemo, useState } from "react"
import { useFavoriteModels } from "./use-favorite-models"

type FavoriteModelItem = ModelConfig & {
  isFavorite: boolean
}

export function ModelsSettings() {
  const signedIn = useOrlonAccount().account.state === "signedIn"
  const { models } = useModel()
  const { isModelHidden } = useUserPreferences()
  const [searchQuery, setSearchQuery] = useState("")

  // Use TanStack Query for favorite models with optimistic updates
  const {
    favoriteModels: currentFavoriteModels,
    updateFavoriteModels,
    updateFavoriteModelsDebounced,
  } = useFavoriteModels()

  // Create favorite models list with additional metadata
  const favoriteModels: FavoriteModelItem[] = useMemo(() => {
    if (!currentFavoriteModels || !Array.isArray(currentFavoriteModels)) {
      return []
    }

    return currentFavoriteModels
      .map((id: string) => {
        const model = models.find((m) => m.id === id)
        if (!model || isModelHidden(model.id)) return null
        return { ...model, isFavorite: true }
      })
      .filter(Boolean) as FavoriteModelItem[]
  }, [currentFavoriteModels, models, isModelHidden])

  // Available models that aren't favorites yet, filtered and grouped by provider
  const availableModelsByProvider = useMemo(() => {
    if (!currentFavoriteModels || !Array.isArray(currentFavoriteModels)) {
      return {}
    }

    const q = searchQuery.trim().toLowerCase()
    const availableModels = models
      .filter(
        (model) =>
          !currentFavoriteModels.includes(model.id) && !isModelHidden(model.id)
      )
      .filter(
        (model) =>
          !q ||
          cleanModelDisplayName(model.name).toLowerCase().includes(q) ||
          companyLabelForModel(model).toLowerCase().includes(q) ||
          model.id.toLowerCase().includes(q)
      )

    return availableModels.reduce(
      (acc, model) => {
        const company = companyLabelForModel(model)

        if (!acc[company]) {
          acc[company] = []
        }

        acc[company].push(model)

        return acc
      },
      {} as Record<string, typeof models>
    )
  }, [models, currentFavoriteModels, isModelHidden, searchQuery])

  // Handle reorder - immediate state update with debounced API call
  const handleReorder = (newOrder: FavoriteModelItem[]) => {
    const newOrderIds = newOrder.map((item) => item.id)

    // Immediate optimistic update with debounced API call
    updateFavoriteModelsDebounced(newOrderIds)
  }

  // Keyboard alternative to dragging: moves a favorite one step.
  const moveFavorite = (id: string, dir: -1 | 1) => {
    const index = favoriteModels.findIndex((m) => m.id === id)
    const next = index + dir
    if (index < 0 || next < 0 || next >= favoriteModels.length) return
    const reordered = [...favoriteModels]
    const [item] = reordered.splice(index, 1)
    reordered.splice(next, 0, item)
    handleReorder(reordered)
  }

  const toggleFavorite = (modelId: string) => {
    if (!signedIn || !currentFavoriteModels || !Array.isArray(currentFavoriteModels)) {
      return
    }

    const isCurrentlyFavorite = currentFavoriteModels.includes(modelId)
    const newIds = isCurrentlyFavorite
      ? currentFavoriteModels.filter((id: string) => id !== modelId)
      : [...currentFavoriteModels, modelId]

    // Optimistic update - immediately updates UI
    updateFavoriteModels(newIds)
  }

  const removeFavorite = (modelId: string) => {
    if (!currentFavoriteModels || !Array.isArray(currentFavoriteModels)) {
      return
    }

    const newIds = currentFavoriteModels.filter((id: string) => id !== modelId)

    // Optimistic update - immediately updates UI
    updateFavoriteModels(newIds)
  }

  return (
    <div className="space-y-6 pb-8">
      <section>
        <h3 className="text-muted-foreground mb-2 px-1 text-[13px] font-medium">
          Favorites <span className="tabular-nums">({favoriteModels.length})</span>
        </h3>
        <AnimatePresence initial={false}>
          {favoriteModels.length > 0 ? (
            <Reorder.Group
              axis="y"
              values={favoriteModels}
              onReorder={handleReorder}
              className="space-y-2"
            >
              {favoriteModels.map((model) => (
                  <Reorder.Item key={model.id} value={model} className="group">
                    <div className={cn(SETTINGS_CARD, "flex items-center gap-3 p-3")}>
                      {/* Drag handle; the buttons beside the name move it with
                          the keyboard too. */}
                      <div
                        aria-hidden
                        className="text-muted-foreground grid shrink-0 place-items-center opacity-60 transition-opacity group-hover:opacity-100"
                      >
                        <DotsSixVerticalIcon className="size-4" />
                      </div>
                      <div className="flex shrink-0 flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveFavorite(model.id, -1)}
                          disabled={model.id === favoriteModels[0]?.id}
                          aria-label={`Move ${model.name} up`}
                          className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring grid size-6 place-items-center rounded outline-none focus-visible:ring-2 disabled:opacity-30 pointer-coarse:size-11"
                        >
                          <CaretUpIcon className="size-3" aria-hidden />

                        </button>
                        <button
                          type="button"
                          onClick={() => moveFavorite(model.id, 1)}
                          disabled={model.id === favoriteModels[favoriteModels.length - 1]?.id}
                          aria-label={`Move ${model.name} down`}
                          className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring grid size-6 place-items-center rounded outline-none focus-visible:ring-2 disabled:opacity-30 pointer-coarse:size-11"
                        >
                          <CaretDownIcon className="size-3" aria-hidden />

                        </button>
                      </div>

                      {/* Provider Icon */}
                      <ModelIcon model={model} className="size-5 shrink-0" />

                      {/* Model Info */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium">
                            {cleanModelDisplayName(model.name)}
                          </span>
                          <div className="text-muted-foreground shrink-0 text-xs">
                            {companyLabelForModel(model)}
                          </div>
                        </div>
                        {model.description && (
                          <p className="text-muted-foreground mt-1 truncate text-xs">
                            {model.description}
                          </p>
                        )}
                      </div>

                      {/* Remove Button */}
                      <button
                        onClick={() => removeFavorite(model.id)}
                        type="button"
                        disabled={favoriteModels.length <= 1}
                        className="text-muted-icon hover:bg-accent hover:text-foreground focus-visible:ring-ring grid size-9 shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-2 disabled:opacity-50 pointer-coarse:size-11"
                        aria-label={`Remove ${model.name} from favorites`}
                        title={
                          favoriteModels.length <= 1
                            ? "At least one favorite model is required"
                            : "Remove from favorites"
                        }
                      >
                        <MinusIcon className="size-4" />
                      </button>
                    </div>
                  </Reorder.Item>
              ))}
            </Reorder.Group>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className={cn(SETTINGS_CARD, "text-muted-foreground flex min-h-24 items-center justify-center p-4")}
            >
              <div className="text-center">
                <StarIcon className="mx-auto mb-2 size-8 opacity-50" />
                <p className="text-sm">No favorite models yet</p>
                <p className="text-xs">Add models from the list below</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <section className="space-y-3">
        <h3 className="text-muted-foreground px-1 text-[13px] font-medium">Available models</h3>
        <Input
          type="search"
          aria-label="Search models"
          placeholder="Search models"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="bg-card h-10 rounded-lg shadow-none pointer-coarse:min-h-11"
        />
        {/* Models grouped by provider */}
        <div className="space-y-6 pb-6">
          {Object.entries(availableModelsByProvider).map(
            ([iconKey, modelsGroup]) => {
              const firstModel = modelsGroup[0]

              return (
                <div key={iconKey} className="space-y-3">
                  <div className="flex items-center gap-2">
                    <ModelIcon model={firstModel} className="size-5" />
                    <h4 className="font-medium">
                      {companyLabelForModel(firstModel)}
                    </h4>
                    <span className="text-muted-foreground text-sm">
                      ({modelsGroup.length}{" "}
                      {modelsGroup.length === 1 ? "model" : "models"})
                    </span>
                  </div>

                  <div className={cn(SETTINGS_CARD, "divide-border/55 divide-y overflow-hidden")}>
                    {modelsGroup.map((model) => (
                      <motion.div
                        key={model.id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="flex items-center justify-between gap-3 p-3"
                      >
                        <div className="flex min-w-0 flex-col">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-sm">{cleanModelDisplayName(model.name)}</span>
                            <span className="text-muted-foreground text-xs">
                              {companyLabelForModel(model)}
                            </span>
                          </div>
                          {model.description && (
                            <span className="text-muted-foreground text-xs">
                              {model.description}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => toggleFavorite(model.id)}
                          type="button"
                          className="text-muted-icon hover:bg-accent hover:text-foreground focus-visible:ring-ring grid size-9 shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-2 pointer-coarse:size-11"
                          aria-label={`Add ${model.name} to favorites`}
                          title="Add to favorites"
                        >
                          <PlusIcon className="size-4" />
                        </button>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )
            }
          )}
        </div>

        {Object.keys(availableModelsByProvider).length === 0 && (
          <div className="text-muted-foreground py-8 text-center text-sm">
            {searchQuery
              ? `No models found matching "${searchQuery}"`
              : "No available models to add"}
          </div>
        )}
      </section>
    </div>
  )
}
