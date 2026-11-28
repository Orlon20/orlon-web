"use client"

import { useSidebar } from "@/components/ui/sidebar"
import { useUserPreferences } from "@/lib/user-preference-store/provider"
import { useCallback, useRef } from "react"

/**
 * Desktop open state lives in the sidebar provider (persisted in the
 * `sidebar_state` cookie so the server renders the right layout). The
 * existing "layout" preference is kept in sync so the Appearance settings
 * reflect the same choice.
 */
export function useSidebarToggle() {
  const sidebar = useSidebar()
  const { preferences, setLayout } = useUserPreferences()
  const { setOpen } = sidebar
  // Not cleared on unmount: pages remount the sidebar, and the provider that
  // receives the write lives at the root, so a late write is still wanted.
  const persistTimer = useRef<number | null>(null)

  const setSidebarOpen = useCallback(
    (open: boolean) => {
      setOpen(open)
      // Persisting the preference re-renders every preference consumer, so
      // it waits until the slide has finished instead of competing with it.
      const layout = open ? "sidebar" : "fullscreen"
      if (persistTimer.current) window.clearTimeout(persistTimer.current)
      persistTimer.current = window.setTimeout(() => {
        persistTimer.current = null
        if (preferences.layout !== layout) setLayout(layout)
      }, 300)
    },
    [setOpen, setLayout, preferences.layout]
  )

  return { ...sidebar, setSidebarOpen }
}
