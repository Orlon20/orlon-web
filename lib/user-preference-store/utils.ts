import {
  ACCENT_STORAGE_KEY,
  isAccentId,
  isThemeId,
  THEME_STORAGE_KEY,
  type AccentId,
  type ThemeId,
} from "@/lib/theme"

export type LayoutType = "sidebar" | "fullscreen"

export type UserPreferences = {
  layout: LayoutType
  promptSuggestions: boolean
  showToolInvocations: boolean
  showConversationPreviews: boolean
  /**
   * Touch only: close the iOS/Android keyboard after a sent message.
   * Off by default, because keeping the keyboard up lets the next message be
   * typed immediately and avoids moving the composer after every send.
   */
  dismissKeyboardAfterSend: boolean
  multiModelEnabled: boolean
  hiddenModels: string[]
  /** Absent until the person picks one; next-themes owns the local default. */
  theme?: ThemeId
  accent?: AccentId
}

export const PREFERENCES_COOKIE = "orlon_prefs"
export const PREFERENCES_STORAGE_KEY = "user-preferences"

/** Authenticated preferences keep their own local key; guests use the shared one. */
export function preferencesStorageKey(userId?: string | null): string {
  return userId ? `${PREFERENCES_STORAGE_KEY}:${userId}` : PREFERENCES_STORAGE_KEY
}

export const defaultPreferences: UserPreferences = {
  layout: "fullscreen",
  promptSuggestions: true,
  showToolInvocations: true,
  showConversationPreviews: true,
  dismissKeyboardAfterSend: true,
  multiModelEnabled: false,
  hiddenModels: [],
}

// Helper functions to convert between API format (snake_case) and frontend format (camelCase)
export function convertFromApiFormat(apiData: Record<string, unknown>): UserPreferences {
  const theme = isThemeId(apiData?.theme) ? apiData.theme : undefined
  const accent = isAccentId(apiData?.accent) ? apiData.accent : undefined
  return {
    layout: apiData.layout === "sidebar" ? "sidebar" : "fullscreen",
    promptSuggestions: typeof apiData.prompt_suggestions === "boolean" ? apiData.prompt_suggestions : true,
    showToolInvocations: typeof apiData.show_tool_invocations === "boolean" ? apiData.show_tool_invocations : true,
    showConversationPreviews: typeof apiData.show_conversation_previews === "boolean" ? apiData.show_conversation_previews : true,
    dismissKeyboardAfterSend: apiData.dismiss_keyboard_after_send !== false,
    multiModelEnabled: typeof apiData.multi_model_enabled === "boolean" ? apiData.multi_model_enabled : false,
    hiddenModels: Array.isArray(apiData.hidden_models) ? (apiData.hidden_models as string[]) : [],
    ...(theme ? { theme } : {}),
    ...(accent ? { accent } : {}),
  }
}

/**
 * Rebuilds preferences read from local storage or a cookie field by field.
 * Untrusted JSON must never spread arbitrary shapes (e.g. `hiddenModels: 123`)
 * into component state.
 */
export function sanitizeLocalPreferences(
  value: unknown,
  fallback: UserPreferences = defaultPreferences
): UserPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...fallback, hiddenModels: [...fallback.hiddenModels] }
  }
  const raw = value as Record<string, unknown>
  const theme = isThemeId(raw.theme) ? raw.theme : fallback.theme
  const accent = isAccentId(raw.accent) ? raw.accent : fallback.accent
  return {
    layout:
      raw.layout === "sidebar" || raw.layout === "fullscreen"
        ? raw.layout
        : fallback.layout,
    promptSuggestions:
      typeof raw.promptSuggestions === "boolean"
        ? raw.promptSuggestions
        : fallback.promptSuggestions,
    showToolInvocations:
      typeof raw.showToolInvocations === "boolean"
        ? raw.showToolInvocations
        : fallback.showToolInvocations,
    showConversationPreviews:
      typeof raw.showConversationPreviews === "boolean"
        ? raw.showConversationPreviews
        : fallback.showConversationPreviews,
    dismissKeyboardAfterSend:
      typeof raw.dismissKeyboardAfterSend === "boolean"
        ? raw.dismissKeyboardAfterSend
        : fallback.dismissKeyboardAfterSend,
    multiModelEnabled:
      typeof raw.multiModelEnabled === "boolean"
        ? raw.multiModelEnabled
        : fallback.multiModelEnabled,
    hiddenModels: Array.isArray(raw.hiddenModels)
      ? raw.hiddenModels
          .filter(
            (model): model is string =>
              typeof model === "string" && model.length <= 160
          )
          .slice(0, 500)
      : [...fallback.hiddenModels],
    ...(theme ? { theme } : {}),
    ...(accent ? { accent } : {}),
  }
}

export function convertToApiFormat(preferences: Partial<UserPreferences>) {
  const apiData: Record<string, unknown> = {}
  if (preferences.layout !== undefined) apiData.layout = preferences.layout
  if (preferences.promptSuggestions !== undefined)
    apiData.prompt_suggestions = preferences.promptSuggestions
  if (preferences.showToolInvocations !== undefined)
    apiData.show_tool_invocations = preferences.showToolInvocations
  if (preferences.showConversationPreviews !== undefined)
    apiData.show_conversation_previews = preferences.showConversationPreviews
  // `dismissKeyboardAfterSend` is a property of this device's keyboard, not
  // of the account, so it is kept in local storage and never sent here.
  if (preferences.multiModelEnabled !== undefined)
    apiData.multi_model_enabled = preferences.multiModelEnabled
  if (preferences.hiddenModels !== undefined)
    apiData.hidden_models = preferences.hiddenModels
  if (preferences.theme !== undefined) apiData.theme = preferences.theme
  if (preferences.accent !== undefined) apiData.accent = preferences.accent
  return apiData
}

/** Merge the next-themes/accent storage into older local preferences. */
export function withStoredAppearance(
  preferences: UserPreferences,
  themeKey: string = THEME_STORAGE_KEY
): UserPreferences {
  if (typeof window === "undefined") return preferences
  let theme = preferences.theme
  let accent = preferences.accent
  try {
    const storedTheme = localStorage.getItem(themeKey)
    const storedAccent = localStorage.getItem(ACCENT_STORAGE_KEY)
    if (isThemeId(storedTheme)) theme = storedTheme
    if (isAccentId(storedAccent)) accent = storedAccent
  } catch {
    // Storage unavailable: keep what the cookie or server provided.
  }
  return {
    ...preferences,
    ...(theme ? { theme } : {}),
    ...(accent ? { accent } : {}),
  }
}
