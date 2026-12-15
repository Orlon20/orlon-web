"use client"

import { useSyncExternalStore } from "react"
import { chatCopy, chatLanguage } from "../chat-language"
import { chatControls } from "../chat-controls-copy"
import { chatSharedCopy } from "../chat-shared-copy"
import { useDevicePrefsInitial } from "./device-context"
import { isCookieMirroredPref, syncDevicePrefsCookie } from "./device-cookie"

/**
 * Settings that belong to this device and hold a value rather than an on/off
 * switch: accessibility choices and custom instructions. Same storage and
 * change event as `device.ts`, so every open tab stays in step.
 */
export type DeviceValue =
  | "chat-language"
  | "text-size"
  | "reduce-motion"
  | "instructions-enabled"
  | "instructions-name"
  | "instructions-about"
  | "instructions-style"
  | "oru-placement"
  | "oru-motion"
  | "oru-size"
  | "oru-accessory"
  | "oru-tint"

const EVENT = "orlon:device-preferences"
const memory = new Map<DeviceValue, string>()
const keyOf = (name: DeviceValue) => `orlon:${name}`

function subscribe(change: () => void) {
  window.addEventListener(EVENT, change)
  window.addEventListener("storage", change)
  return () => {
    window.removeEventListener(EVENT, change)
    window.removeEventListener("storage", change)
  }
}

export function readDeviceValue(name: DeviceValue, fallback = ""): string {
  if (typeof window === "undefined") return fallback
  try {
    return window.localStorage.getItem(keyOf(name)) ?? fallback
  } catch {
    return memory.get(name) ?? fallback
  }
}

export function useChatLanguage() {
  const [value, setLanguage] = useDeviceValue("chat-language", "en")
  const language = chatLanguage(value)
  return { language, copy: chatCopy[language], controls: chatControls[language], shared: chatSharedCopy[language], setLanguage }
}

export function writeDeviceValue(name: DeviceValue, value: string) {
  try {
    if (value) window.localStorage.setItem(keyOf(name), value)
    else window.localStorage.removeItem(keyOf(name))
  } catch {
    memory.set(name, value)
  }
  if (isCookieMirroredPref(name)) {
    syncDevicePrefsCookie(name, value)
  }
  window.dispatchEvent(new Event(EVENT))
}

export function useDeviceValue(name: DeviceValue, fallback = "") {
  const initial = useDevicePrefsInitial()
  const serverFallback = name in initial ? initial[name] : fallback
  const value = useSyncExternalStore(
    subscribe,
    () => readDeviceValue(name, fallback),
    () => serverFallback
  )
  return [value, (next: string) => writeDeviceValue(name, next)] as const
}

/* ---------------- Custom instructions ---------------- */

export const INSTRUCTION_LIMITS = { name: 40, about: 1500, style: 1500 }

/**
 * The person's custom instructions as one block for the model, or "" when
 * they are off or empty. Kept short and labelled so the model can tell what
 * is a fact about the person and what is a preference about answers.
 */
export function customInstructionsText(input: {
  enabled: boolean
  name: string
  about: string
  style: string
}): string {
  if (!input.enabled) return ""
  const name = input.name.trim().slice(0, INSTRUCTION_LIMITS.name)
  const about = input.about.trim().slice(0, INSTRUCTION_LIMITS.about)
  const style = input.style.trim().slice(0, INSTRUCTION_LIMITS.style)
  const parts = [
    name ? `Call the person: ${name}` : "",
    about ? `About the person:\n${about}` : "",
    style ? `How they want answers:\n${style}` : "",
  ].filter(Boolean)
  return parts.join("\n\n")
}

/** The current device's instructions, for code outside React. */
export function readCustomInstructions(): string {
  return customInstructionsText({
    enabled: readDeviceValue("instructions-enabled", "on") !== "off",
    name: readDeviceValue("instructions-name"),
    about: readDeviceValue("instructions-about"),
    style: readDeviceValue("instructions-style"),
  })
}

/** Live instructions text, re-rendering when any part changes. */
export function useCustomInstructions(): string {
  return useSyncExternalStore(subscribe, readCustomInstructions, () => "")
}
