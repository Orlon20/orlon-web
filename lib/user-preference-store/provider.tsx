"use client"

import { isSupabaseEnabled } from "@/lib/supabase/config"
import {
  getThemeStorageKey,
  THEME_STORAGE_KEY,
  type AccentId,
  type ThemeId,
} from "@/lib/theme"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createContext, ReactNode, useContext, useRef } from "react"
import {
  convertFromApiFormat,
  convertToApiFormat,
  defaultPreferences,
  PREFERENCES_COOKIE,
  PREFERENCES_STORAGE_KEY,
  preferencesStorageKey,
  sanitizeLocalPreferences,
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
  themeKey: string = THEME_STORAGE_KEY,
  storageKey: string = PREFERENCES_STORAGE_KEY
): UserPreferences {
  if (typeof window === "undefined") return fallback

  let preferences = fallback
  try {
    const stored = localStorage.getItem(storageKey)
    if (stored) {
      try {
        preferences = sanitizeLocalPreferences(JSON.parse(stored), fallback)
      } catch {
        // fallback to legacy layout storage if JSON parsing fails
      }
    } else {
      const layout = localStorage.getItem(LAYOUT_STORAGE_KEY)
      if (layout === "sidebar" || layout === "fullscreen") {
        preferences = { ...fallback, layout }
      }
    }
  } catch {
    // Storage unavailable: use the server/initial preferences.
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
function localKeyboardPreference(
  fallback: boolean,
  storageKey: string = PREFERENCES_STORAGE_KEY
): boolean {
  if (typeof window === "undefined") return fallback
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) || "null")
    return typeof parsed?.dismissKeyboardAfterSend === "boolean"
      ? parsed.dismissKeyboardAfterSend
      : fallback
  } catch {
    return fallback
  }
}

function saveLocalKeyboardPreference(
  enabled: boolean,
  storageKey: string = PREFERENCES_STORAGE_KEY
) {
  if (typeof window === "undefined") return
  try {
    const raw = localStorage.getItem(storageKey) || "{}"
    const stored = sanitizeLocalPreferences(JSON.parse(raw))
    localStorage.setItem(
      storageKey,
      JSON.stringify({ ...stored, dismissKeyboardAfterSend: enabled })
    )
  } catch {
    // Storage unavailable: the setting still applies for this session.
  }
}

function saveToLocalStorage(
  preferences: UserPreferences,
  storageKey: string = PREFERENCES_STORAGE_KEY,
  mirrorGuest = true
) {
  if (typeof window === "undefined") return

  try {
    localStorage.setItem(storageKey, JSON.stringify(preferences))
    // Guest preferences also keep the legacy layout key and the SSR cookie.
    // Account-scoped copies must never leak into another account or a guest.
    if (storageKey === PREFERENCES_STORAGE_KEY) {
      localStorage.setItem(LAYOUT_STORAGE_KEY, preferences.layout)
      if (mirrorGuest && typeof document !== "undefined") {
        document.cookie = `${PREFERENCES_COOKIE}=${encodeURIComponent(
          JSON.stringify(preferences)
        )}; Path=/; Max-Age=31536000; SameSite=Lax`
      }
    }
  } catch {
    // Storage unavailable: the setting still applies for this session.
  }
}

function mergePreferenceKeys(
  base: UserPreferences,
  patch: Partial<UserPreferences>,
  keys: Array<keyof UserPreferences>
): UserPreferences {
  const next = { ...base }
  for (const key of keys) {
    if (patch[key] !== undefined) {
      Object.assign(next, { [key]: patch[key] })
    }
  }
  return next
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
  const localStorageKey = preferencesStorageKey(isAuthenticated ? userId : null)
  // Match the key next-themes uses on the server: per account once a synced
  // theme exists, otherwise the shared key that preserves older local choices.
  const themeStorageKey =
    isAuthenticated && initialPreferences?.theme
      ? getThemeStorageKey(userId)
      : THEME_STORAGE_KEY
  const queryKey = ["user-preferences", userId]
  const queryClient = useQueryClient()
  const mutationVersion = useRef(0)
  const latestByKey = useRef(new Map<keyof UserPreferences, number>())

  // Merge initial preferences with defaults
  const getInitialData = (): UserPreferences => {
    if (initialPreferences && isAuthenticated) {
      return {
        ...initialPreferences,
        dismissKeyboardAfterSend: localKeyboardPreference(
          initialPreferences.dismissKeyboardAfterSend,
          localStorageKey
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
      queryKey,
      queryFn: async () => {
        if (!isAuthenticated) {
          const stored = getLocalStoragePreferences(
            initialPreferences ?? defaultPreferences,
            themeStorageKey,
            localStorageKey
          )
          saveToLocalStorage(stored, localStorageKey)
          return stored
        }

        try {
          const saved = await fetchUserPreferences()
          return {
            ...saved,
            dismissKeyboardAfterSend: localKeyboardPreference(
              saved.dismissKeyboardAfterSend,
              localStorageKey
            ),
          }
        } catch (error) {
          console.error(
            "Failed to fetch user preferences, falling back to localStorage:",
            error
          )
          return getLocalStoragePreferences(
            initialPreferences ?? defaultPreferences,
            themeStorageKey,
            localStorageKey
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
    // Opaque scope id is required by TanStack Query to serialize mutations
    // for this account. This keeps an older response from landing after a
    // newer server write in the same browser session.
    scope: { id: `user-preferences:${userId ?? "guest"}` },
    mutationFn: async (update: Partial<UserPreferences>) => {
      // onMutate has already applied this update optimistically, so the
      // cache is the current value — reading the `preferences` closure here
      // would lose updates from rapid successive toggles.
      const base =
        queryClient.getQueryData<UserPreferences>(queryKey) ?? preferences
      const updated = { ...base, ...update }

      if (!isAuthenticated) {
        saveToLocalStorage(updated, localStorageKey)
        return updated
      }

      // The keyboard choice is this device's, so it is written separately
      // instead of replacing the rest of the local copy with server data.
      if (typeof update.dismissKeyboardAfterSend === "boolean")
        saveLocalKeyboardPreference(
          update.dismissKeyboardAfterSend,
          localStorageKey
        )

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
            updated.dismissKeyboardAfterSend,
            localStorageKey
          ),
        }
      } catch (error) {
        console.error(
          "Failed to update user preferences in database, falling back to localStorage:",
          error
        )
        saveToLocalStorage(updated, localStorageKey, false)
        return updated
      }
    },
    onMutate: async (update) => {
      const version = ++mutationVersion.current
      for (const key of Object.keys(update) as Array<keyof UserPreferences>) {
        latestByKey.current.set(key, version)
      }
      await queryClient.cancelQueries({ queryKey })

      const previous = queryClient.getQueryData<UserPreferences>(queryKey)
      const optimistic = previous ? { ...previous, ...update } : previous
      if (optimistic) queryClient.setQueryData(queryKey, optimistic)

      return { previous, version }
    },
    onError: (_err, update, context) => {
      if (!context?.previous) return
      const previous = context.previous
      queryClient.setQueryData<UserPreferences>(queryKey, (current) => {
        if (!current) return current
        return mergePreferenceKeys(
          current,
          previous,
          (Object.keys(update) as Array<keyof UserPreferences>).filter(
            (key) => latestByKey.current.get(key) === context.version
          )
        )
      })
    },
    onSuccess: (data, update, context) => {
      queryClient.setQueryData<UserPreferences>(queryKey, (current) => {
        if (!current) return data
        const keys = (Object.keys(update) as Array<keyof UserPreferences>).filter(
          (key) =>
            Boolean(context) &&
            context?.version === latestByKey.current.get(key) &&
            key in data
        )
        return mergePreferenceKeys(current, data, keys)
      })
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
      queryClient.getQueryData<UserPreferences>(queryKey)?.hiddenModels ||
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
