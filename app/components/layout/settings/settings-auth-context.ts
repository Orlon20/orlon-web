"use client"

import type { AuthMode } from "@/app/components/layout/account/orlon-auth-dialog"
import { createContext, useContext } from "react"

/**
 * Lets a Settings panel ask for sign-in without stacking a second modal on
 * top of Settings. `null` means no host handles it, so the panel shows its
 * own dialog.
 */
export const SettingsAuthContext = createContext<
  ((mode: AuthMode) => void) | null
>(null)

export const useSettingsAuth = () => useContext(SettingsAuthContext)
