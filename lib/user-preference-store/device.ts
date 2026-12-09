"use client"

import { useSyncExternalStore } from "react"
import { useDevicePrefsInitial } from "./device-context"
import { syncDevicePrefsCookie } from "./device-cookie"

type Preference =
  | "enter-to-send"
  | "theme-motion"
  | "attach-long-pastes"
  | "oru-companion"
  | "stage-grid"
const DEFAULT_OFF = new Set<Preference>(["stage-grid"])
const event = "orlon:device-preferences"
const values = new Map<Preference, boolean>()
const keyOf = (name: Preference) => `orlon:${name}`

function subscribe(change: () => void) {
  window.addEventListener(event, change)
  window.addEventListener("storage", change)
  return () => {
    window.removeEventListener(event, change)
    window.removeEventListener("storage", change)
  }
}

export function useDevicePreference(name: Preference) {
  const initial = useDevicePrefsInitial()
  const defaultOff = DEFAULT_OFF.has(name)
  const serverFallback =
    name in initial
      ? defaultOff
        ? initial[name] === "on"
        : initial[name] !== "off"
      : !defaultOff
  const value = useSyncExternalStore(
    subscribe,
    () => {
      try {
        const stored = window.localStorage.getItem(keyOf(name))
        return defaultOff ? stored === "on" : stored !== "off"
      } catch {
        return values.get(name) ?? serverFallback
      }
    },
    () => serverFallback
  )

  const setValue = (enabled: boolean) => {
    const serialized = enabled ? "on" : "off"
    try {
      window.localStorage.setItem(keyOf(name), serialized)
    } catch {
      values.set(name, enabled)
    }
    syncDevicePrefsCookie(name, serialized)
    window.dispatchEvent(new Event(event))
  }
  return [value, setValue] as const
}
