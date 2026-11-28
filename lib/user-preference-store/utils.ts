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
  multiModelEnabled: boolean
  hiddenModels: string[]
  /** Absent until the person picks one; next-themes owns the local default. */
  theme?: ThemeId
  accent?: AccentId
}

export const PREFERENCES_COOKIE = "orlon_prefs"

export const defaultPreferences: UserPreferences = {
  layout: "fullscreen",
  promptSuggestions: true,
  showToolInvocations: true,
  showConversationPreviews: true,
  multiModelEnabled: false,
  hiddenModels: [],
}

// Helper functions to convert between API format (snake_case) and frontend format (camelCase)
export function convertFromApiFormat(apiData: any): UserPreferences {
  const theme = isThemeId(apiData?.theme) ? apiData.theme : undefined
  const accent = isAccentId(apiData?.accent) ? apiData.accent : undefined
  return {
    layout: apiData.layout || "fullscreen",
    promptSuggestions: apiData.prompt_suggestions ?? true,
    showToolInvocations: apiData.show_tool_invocations ?? true,
    showConversationPreviews: apiData.show_conversation_previews ?? true,
    multiModelEnabled: apiData.multi_model_enabled ?? false,
    hiddenModels: apiData.hidden_models || [],
    ...(theme ? { theme } : {}),
    ...(accent ? { accent } : {}),
  }
}

export function convertToApiFormat(preferences: Partial<UserPreferences>) {
  const apiData: any = {}
  if (preferences.layout !== undefined) apiData.layout = preferences.layout
  if (preferences.promptSuggestions !== undefined)
    apiData.prompt_suggestions = preferences.promptSuggestions
  if (preferences.showToolInvocations !== undefined)
    apiData.show_tool_invocations = preferences.showToolInvocations
  if (preferences.showConversationPreviews !== undefined)
    apiData.show_conversation_previews = preferences.showConversationPreviews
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
