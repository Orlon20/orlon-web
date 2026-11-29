"use client"

import { useOrlonAccount } from "@/lib/orlon/account-provider"
import {
  applyAccent,
  getStoredAccent,
  isAccentId,
  isThemeId,
  type AccentId,
  type ThemeId,
} from "@/lib/theme"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { useTheme } from "next-themes"
import { useEffect, useRef } from "react"

/**
 * The server passes a signed-in person's saved theme to next-themes as the
 * default, so the first paint is already correct. This syncs an account
 * choice after mount on a device whose local copy is older, and applies the
 * accent for local-only visitors.
 */
export function ThemeSync({
  syncedTheme = null,
  syncedAccent = null,
}: {
  syncedTheme?: ThemeId | null
  syncedAccent?: AccentId | null
}) {
  const { setTheme } = useTheme()
  const { preferences, isLoading } = useUserPreferences()
  const { account } = useOrlonAccount()
  const lastApplied = useRef<{ theme: ThemeId | null; accent: AccentId | null }>({
    theme: null,
    accent: null,
  })

  useEffect(() => {
    if (isLoading) return
    const signedIn = account.state === "signedIn" || account.state === "pending"
    // The account's choice wins over a stale local one. When the account has
    // never chosen, keep what this device already shows.
    const accent =
      signedIn && isAccentId(syncedAccent)
        ? syncedAccent
        : isAccentId(preferences.accent)
          ? preferences.accent
          : getStoredAccent()
    if (lastApplied.current.accent !== accent) {
      applyAccent(accent)
      lastApplied.current.accent = accent
    }

    const theme =
      signedIn && isThemeId(syncedTheme)
        ? syncedTheme
        : isThemeId(preferences.theme)
          ? preferences.theme
          : null
    if (theme && lastApplied.current.theme !== theme) {
      setTheme(theme)
      lastApplied.current.theme = theme
    }
  }, [
    account.state,
    isLoading,
    preferences.accent,
    preferences.theme,
    setTheme,
    syncedAccent,
    syncedTheme,
  ])

  return null
}
