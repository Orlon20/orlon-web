"use client"

import { useOrlonAccount } from "@/lib/orlon/account-provider"
import {
  THEMES,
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
  const { setTheme, resolvedTheme } = useTheme()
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

  // Keep the browser chrome matched to the page: the static theme-color
  // metas in the root viewport only know light vs dark, so a Forest or
  // Aurora theme kept Graphite's #121214 bar. Point the no-media meta at
  // the resolved theme's palette bg whenever it changes.
  useEffect(() => {
    if (!resolvedTheme || !isThemeId(resolvedTheme)) return
    const bg = THEMES.find((t) => t.id === resolvedTheme)?.palette.bg
    if (!bg) return
    let meta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]:not([media])'
    )
    if (!meta) {
      meta = document.createElement("meta")
      meta.name = "theme-color"
      document.head.appendChild(meta)
    }
    if (meta.content !== bg) meta.content = bg
  }, [resolvedTheme])

  return null
}
