"use client"

import { useSyncExternalStore } from "react"
import {
  DEFAULT_THINKING_EFFORT,
  parseThinkingEffort,
  type ThinkingEffort,
} from "./config"

// Device-local preference, like the other local UI preferences. Read at send
// time so each request uses the level chosen when it was sent.
const STORAGE_KEY = "orlon-thinking-effort"
const listeners = new Set<() => void>()

export function getThinkingEffort(): ThinkingEffort {
  if (typeof window === "undefined") return DEFAULT_THINKING_EFFORT
  try {
    return (
      parseThinkingEffort(window.localStorage.getItem(STORAGE_KEY)) ??
      DEFAULT_THINKING_EFFORT
    )
  } catch {
    return DEFAULT_THINKING_EFFORT
  }
}

export function setThinkingEffort(effort: ThinkingEffort) {
  try {
    window.localStorage.setItem(STORAGE_KEY, effort)
  } catch {
    // Storage can be unavailable (private mode); keep the in-memory value.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

export function useThinkingEffort(): ThinkingEffort {
  return useSyncExternalStore(
    subscribe,
    getThinkingEffort,
    () => DEFAULT_THINKING_EFFORT
  )
}
