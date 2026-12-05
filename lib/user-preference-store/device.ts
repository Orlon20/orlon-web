"use client"

import { useSyncExternalStore } from "react"

type Preference =
  | "enter-to-send"
  | "theme-motion"
  | "attach-long-pastes"
  | "oru-companion"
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
  const value = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(keyOf(name)) !== "off"
      } catch {
        return values.get(name) ?? true
      }
    },
    () => true
  )

  const setValue = (enabled: boolean) => {
    try {
      window.localStorage.setItem(keyOf(name), enabled ? "on" : "off")
    } catch {
      values.set(name, enabled)
    }
    window.dispatchEvent(new Event(event))
  }
  return [value, setValue] as const
}
