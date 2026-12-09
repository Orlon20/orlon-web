"use client"

import { isSupabaseEnabled } from "@/lib/supabase/config"
import {
  getThemeStorageKey,
  THEME_STORAGE_KEY,
  type AccentId,
  type ThemeId,
} from "@/lib/theme"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createContext, ReactNode, useContext } from "react"
import {
  convertFromApiFormat,
  convertToApiFormat,
  defaultPreferences,
  PREFERENCES_COOKIE,
  withStoredAppearance,
  type LayoutType,
  type UserPreferences,
} from "./utils"

export {
  type LayoutType,
  type UserPreferences,
  convertFromApiFormat,
  convertToApiFormat,
}

const PREFERENCES_STORAGE_KEY = "user-preferences"
const LAYOUT_STORAGE_KEY = "preferred-layout"

interface UserPreferencesContextType {
  preferences: UserPreferences
  setLayout: (layout: LayoutType) => void
  setPromptSuggestions: (enabled: boolean) => void
  setShowToolInvocations: (enabled: boolean) => void
  setShowConversationPreviews: (enabled: boolean) => void
  setDismissKeyboardAfterSend: (enabled: boolean) => void
  setThemePreference: (theme: ThemeId) => void
  setAccentPreference: (accent: AccentId) => void
  toggleModelVisibility: (modelId: string) => void
  isModelHidden: (modelId: string) => boolean
  isLoading: boolean
}

const UserPreferencesContext = createContext<
  UserPreferencesContextType | undefined
>(undefined)

async function fetchUserPreferences(): Promise<UserPreferences> {
  const response = await fetch("/api/user-preferences")
  if (!response.ok) {
    throw new Error("Failed to fetch user preferences")
  }
  const data = await response.json()
  return convertFromApiFormat(data)
}

async function updateUserPreferences(
  update: Partial<UserPreferences>
): Promise<UserPreferences> {
  const response = await fetch("/api/user-preferences", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(convertToApiFormat(update)),
  })

  if (!response.ok) {
    throw new Error("Failed to update user preferences")
  }

  const data = await response.json()
  return convertFromApiFormat(data)
}

function getLocalStoragePreferences(
  fallback: UserPreferences = defaultPreferences,
  themeKey: string = THEME_STORAGE_KEY
): UserPreferences {
  if (typeof window === "undefined") return fallback

  let preferences = fallback
  const stored = localStorage.getItem(PREFERENCES_STORAGE_KEY)
  if (stored) {
    try {
      const parsed = JSON.parse(stored)
      if (parsed && typeof parsed === "object") {
        preferences = { ...fallback, ...parsed }
      }
    } catch {
      // fallback to legacy layout storage if JSON parsing fails
    }
  } else {
    const layout = localStorage.getItem(LAYOUT_STORAGE_KEY) as LayoutType | null
    if (layout) preferences = { ...fallback, layout }
  }

  // Theme and accent have their own keys, and next-themes reads them before
  // this provider mounts. They win so state never disagrees with the paint.
  return withStoredAppearance(preferences, themeKey)
}

/**
 * The keyboard preference belongs to this device, not the account. A phone
 * and a desktop should not overwrite each other's choice, and it must keep
 * working when an older server has no column for it.
 */
function localKeyboardPreference(fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback
  try {
    const parsed = JSON.parse(
      localStorage.getItem(PREFERENCES_STORAGE_KEY) || "null"
    )
    return typeof parsed?.dismissKeyboardAfterSend === "boolean"
      ? parsed.dismissKeyboardAfterSend
      : fallback
  } catch {
    return fallback
  }
}

function saveLocalKeyboardPreference(enabled: boolean) {
  if (typeof window === "undefined") return
  try {
    const stored = JSON.parse(
      localStorage.getItem(PREFERENCES_STORAGE_KEY) || "{}"
    )
    localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ ...stored, dismissKeyboardAfterSend: enabled })
    )
  } catch {
    // Storage unavailable: the setting still applies for this session.
  }
}

function saveToLocalStorage(preferences: UserPreferences) {
  if (typeof window === "undefined") return

  localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences))
  localStorage.setItem(LAYOUT_STORAGE_KEY, preferences.layout)
  // Mirrored to a cookie so the server renders the same preferences the
  // browser has, avoiding hydration mismatches for guests.
  document.cookie = `${PREFERENCES_COOKIE}=${encodeURIComponent(
    JSON.stringify(preferences)
  )}; Path=/; Max-Age=31536000; SameSite=Lax`
}

export function UserPreferencesProvider({
  children,
  userId,
  initialPreferences,
}: {
  children: ReactNode
  userId?: string
  initialPreferences?: UserPreferences
}) {
  // Without an auth backend the "guest" profile is local-only, so its
  // preferences must never hit the database routes.
  const isAuthenticated = !!userId && isSupabaseEnabled
  // Match the key next-themes uses on the server: per account once a synced
  // theme exists, otherwise the shared key that preserves older local choices.
  const themeStorageKey =
    isAuthenticated && initialPreferences?.theme
      ? getThemeStorageKey(userId)
      : THEME_STORAGE_KEY
  const queryClient = useQueryClient()

  // Merge initial preferences with defaults
  const getInitialData = (): UserPreferences => {
    if (initialPreferences && isAuthenticated) {
      return {
        ...initialPreferences,
        dismissKeyboardAfterSend: localKeyboardPreference(
          initialPreferences.dismissKeyboardAfterSend
        ),
      }
    }

    if (!isAuthenticated) {
      // The server rendered with the cookie copy (or defaults); start from
      // the same value so hydration matches, then sync from localStorage.
      return initialPreferences ?? defaultPreferences
    }

    return defaultPreferences
  }

  // Query for user preferences
  const { data: preferences = getInitialData(), isLoading } =
    useQuery<UserPreferences>({
      queryKey: ["user-preferences", userId],
      queryFn: async () => {
        if (!isAuthenticated) {
          const stored = getLocalStoragePreferences(
            initialPreferences ?? defaultPreferences,
            themeStorageKey
          )
          saveToLocalStorage(stored)
          return stored
        }

        try {
          const saved = await fetchUserPreferences()
          return {
            ...saved,
            dismissKeyboardAfterSend: localKeyboardPreference(
              saved.dismissKeyboardAfterSend
            ),
          }
        } catch (error) {
          console.error(
            "Failed to fetch user preferences, falling back to localStorage:",
            error
          )
          return getLocalStoragePreferences(
            initialPreferences ?? defaultPreferences,
            themeStorageKey
          )
        }
      },
      enabled: typeof window !== "undefined",
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: (failureCount) => {
        // Only retry for authenticated users and network errors
        return isAuthenticated && failureCount < 2
      },
      // Use initial data if available to avoid unnecessary API calls
      initialData:
        initialPreferences && isAuthenticated ? getInitialData() : undefined,
    })

  // Mutation for updating preferences
  const mutation = useMutation({
    mutationFn: async (update: Partial<UserPreferences>) => {
      // onMutate has already applied this update optimistically, so the
      // cache is the current value — reading the `preferences` closure here
      // would lose updates from rapid successive toggles.
      const base =
        queryClient.getQueryData<UserPreferences>(["user-preferences", userId]) ??
        preferences
      const updated = { ...base, ...update }

      if (!isAuthenticated) {
        saveToLocalStorage(updated)
        return updated
      }

      // The keyboard choice is this device's, so it is written separately
      // instead of replacing the rest of the local copy with server data.
      if (typeof update.dismissKeyboardAfterSend === "boolean")
        saveLocalKeyboardPreference(update.dismissKeyboardAfterSend)

      // The API does not know about `dismissKeyboardAfterSend`; sending an
      // unknown column would fail on a server that has not been migrated.
      const remote = { ...update }
      delete remote.dismissKeyboardAfterSend
      if (!Object.keys(remote).length) return updated

      try {
        const saved = await updateUserPreferences(remote)
        return {
          ...saved,
          dismissKeyboardAfterSend: localKeyboardPreference(
            updated.dismissKeyboardAfterSend
          ),
        }
      } catch (error) {
        console.error(
          "Failed to update user preferences in database, falling back to localStorage:",
          error
        )
        saveToLocalStorage(updated)
        return updated
      }
    },
    onMutate: async (update) => {
      const queryKey = ["user-preferences", userId]
      await queryClient.cancelQueries({ queryKey })

      const previous = queryClient.getQueryData<UserPreferences>(queryKey)
      const optimistic = { ...previous, ...update }
      queryClient.setQueryData(queryKey, optimistic)

      return { previous }
    },
    onError: (_err, _update, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["user-preferences", userId], context.previous)
      }
    },
    onSuccess: (data) => {
      queryClient.setQueryData(["user-preferences", userId], data)
    },
  })

  const updatePreferences = mutation.mutate

  const setLayout = (layout: LayoutType) => {
    updatePreferences({ layout })
  }

  const setPromptSuggestions = (enabled: boolean) => {
    updatePreferences({ promptSuggestions: enabled })
  }

  const setShowToolInvocations = (enabled: boolean) => {
    updatePreferences({ showToolInvocations: enabled })
  }

  const setShowConversationPreviews = (enabled: boolean) => {
    updatePreferences({ showConversationPreviews: enabled })
  }

  const setDismissKeyboardAfterSend = (enabled: boolean) => {
    updatePreferences({ dismissKeyboardAfterSend: enabled })
  }

  const setThemePreference = (theme: ThemeId) => {
    updatePreferences({ theme })
  }

  const setAccentPreference = (accent: AccentId) => {
    updatePreferences({ accent })
  }

  const toggleModelVisibility = (modelId: string) => {
    // Read the cache at call time: rapid double-toggles must each see the
    // previous toggle's effect, not the render-time `preferences` snapshot.
    const currentHidden =
      queryClient.getQueryData<UserPreferences>(["user-preferences", userId])
        ?.hiddenModels ||
      preferences.hiddenModels ||
      []
    const isHidden = currentHidden.includes(modelId)
    const newHidden = isHidden
      ? currentHidden.filter((id) => id !== modelId)
      : [...currentHidden, modelId]

    updatePreferences({ hiddenModels: newHidden })
  }

  const isModelHidden = (modelId: string) => {
    return (preferences.hiddenModels || []).includes(modelId)
  }

  return (
    <UserPreferencesContext.Provider
      value={{
        preferences,
        setLayout,
        setPromptSuggestions,
        setShowToolInvocations,
        setShowConversationPreviews,
        setDismissKeyboardAfterSend,
        setThemePreference,
        setAccentPreference,
        toggleModelVisibility,
        isModelHidden,
        isLoading,
      }}
    >
      {children}
    </UserPreferencesContext.Provider>
  )
}

export function useUserPreferences() {
  const context = useContext(UserPreferencesContext)
  if (!context) {
    throw new Error(
      "useUserPreferences must be used within UserPreferencesProvider"
    )
  }
  return context
}
