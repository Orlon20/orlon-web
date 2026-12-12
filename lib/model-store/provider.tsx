"use client"

import { fetchClient } from "@/lib/fetch"
import type { ModelConfig } from "@/lib/models/types"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"

type ModelContextType = {
  models: ModelConfig[]
  favoriteModels: string[]
  isLoading: boolean
  error: string | null
  refreshModels: () => Promise<void>
  refreshFavoriteModels: () => Promise<void>
  refreshFavoriteModelsSilent: () => Promise<void>
  refreshAll: () => Promise<void>
}

const ModelContext = createContext<ModelContextType | undefined>(undefined)

export function ModelProvider({ children }: { children: React.ReactNode }) {
  const [models, setModels] = useState<ModelConfig[]>([])
  const [favoriteModels, setFavoriteModels] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // A slow guest-catalog fetch must not overwrite the signed-in catalog that
  // a later refresh already applied: only the newest request may commit.
  const modelsGeneration = useRef(0)

  const fetchModels = useCallback(async () => {
    const generation = ++modelsGeneration.current
    try {
      const response = await fetchClient("/api/models")
      if (!response.ok) {
        throw new Error("Failed to fetch models")
      }

      const data = await response.json().catch(() => ({}))
      if (generation !== modelsGeneration.current) return
      setModels(Array.isArray(data.models) ? data.models : [])
      setError(typeof data.error === "string" && data.error ? data.error : null)
    } catch (fetchError) {
      if (generation !== modelsGeneration.current) return
      console.error("Failed to fetch models:", fetchError)
      setModels([])
      setError("Couldn't load the Orlon model catalog.")
    }
  }, [])

  const fetchFavoriteModels = useCallback(async () => {
    // Favourites are stored per Supabase user; there is nothing to fetch
    // without an auth backend (the route would only return a 500).
    if (!isSupabaseEnabled) return
    try {
      const response = await fetchClient(
        "/api/user-preferences/favorite-models"
      )
      if (response.ok) {
        const data = await response.json().catch(() => ({}))
        setFavoriteModels(
          Array.isArray(data.favorite_models) ? data.favorite_models : []
        )
      }
      // On failure keep the last known favorites: a transient error must not
      // silently un-favorite everything the person picked.
    } catch (error) {
      console.error("Failed to fetch favorite models:", error)
    }
  }, [])

  const refreshModels = useCallback(async () => {
    setIsLoading(true)
    try {
      await fetchModels()
    } finally {
      setIsLoading(false)
    }
  }, [fetchModels])

  const refreshFavoriteModels = useCallback(async () => {
    setIsLoading(true)
    try {
      await fetchFavoriteModels()
    } finally {
      setIsLoading(false)
    }
  }, [fetchFavoriteModels])

  const refreshFavoriteModelsSilent = useCallback(async () => {
    try {
      await fetchFavoriteModels()
    } catch (error) {
      console.error(
        "❌ ModelProvider: Failed to silently refresh favorite models:",
        error
      )
    }
  }, [fetchFavoriteModels])

  const refreshAll = useCallback(async () => {
    setIsLoading(true)
    try {
      await Promise.all([fetchModels(), fetchFavoriteModels()])
    } finally {
      setIsLoading(false)
    }
  }, [fetchModels, fetchFavoriteModels])

  // Initial data fetch
  useEffect(() => {
    refreshAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Only run once on mount

  return (
    <ModelContext.Provider
      value={{
        models,
        favoriteModels,
        isLoading,
        error,
        refreshModels,
        refreshFavoriteModels,
        refreshFavoriteModelsSilent,
        refreshAll,
      }}
    >
      {children}
    </ModelContext.Provider>
  )
}

// Custom hook to use the model context
export function useModel() {
  const context = useContext(ModelContext)
  if (context === undefined) {
    throw new Error("useModel must be used within a ModelProvider")
  }
  return context
}
