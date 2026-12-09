"use client"

import { useTheme } from "next-themes"
import { useCallback, useSyncExternalStore } from "react"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { useDeviceValue } from "@/lib/user-preference-store/device-values"
import {
  DEFAULT_ORU_CUSTOMIZATION,
  sanitizeOruAccessory,
  sanitizeOruMotion,
  sanitizeOruPlacement,
  sanitizeOruSize,
  sanitizeOruTint,
  wornOruAccessory,
  type OruAccessory,
  type OruCustomization,
  type OruMotion,
  type OruPlacement,
  type OruSize,
  type OruTint,
} from "./oru-preferences-config"

export * from "./oru-preferences-config"

const noop = () => () => {}

export function useOruCustomization(): OruCustomization & {
  /** The accessory to draw: the choice, or a seasonal one on the default. */
  worn: OruAccessory
  setEnabled: (enabled: boolean) => void
  setPlacement: (placement: OruPlacement) => void
  setMotion: (motion: OruMotion) => void
  setSize: (size: OruSize) => void
  setAccessory: (accessory: OruAccessory) => void
  setTint: (tint: OruTint) => void
  resetAll: () => void
} {
  const { resolvedTheme } = useTheme()
  // The server can't know the theme, so the seasonal accessory waits for
  // hydration; otherwise the first client render would not match the HTML.
  const hydrated = useSyncExternalStore(
    noop,
    () => true,
    () => false
  )
  const [enabled, setEnabled] = useDevicePreference("oru-companion")
  const [rawPlacement, setRawPlacement] = useDeviceValue(
    "oru-placement",
    DEFAULT_ORU_CUSTOMIZATION.placement
  )
  const [rawMotion, setRawMotion] = useDeviceValue(
    "oru-motion",
    DEFAULT_ORU_CUSTOMIZATION.motion
  )
  const [rawSize, setRawSize] = useDeviceValue(
    "oru-size",
    DEFAULT_ORU_CUSTOMIZATION.size
  )
  const [rawAccessory, setRawAccessory] = useDeviceValue(
    "oru-accessory",
    DEFAULT_ORU_CUSTOMIZATION.accessory
  )
  const [rawTint, setRawTint] = useDeviceValue(
    "oru-tint",
    DEFAULT_ORU_CUSTOMIZATION.tint
  )

  const setPlacement = useCallback(
    (next: OruPlacement) => setRawPlacement(sanitizeOruPlacement(next)),
    [setRawPlacement]
  )
  const setMotion = useCallback(
    (next: OruMotion) => setRawMotion(sanitizeOruMotion(next)),
    [setRawMotion]
  )
  const setSize = useCallback(
    (next: OruSize) => setRawSize(sanitizeOruSize(next)),
    [setRawSize]
  )
  const setAccessory = useCallback(
    (next: OruAccessory) => setRawAccessory(sanitizeOruAccessory(next)),
    [setRawAccessory]
  )
  const setTint = useCallback(
    (next: OruTint) => setRawTint(sanitizeOruTint(next)),
    [setRawTint]
  )

  const resetAll = useCallback(() => {
    setEnabled(DEFAULT_ORU_CUSTOMIZATION.enabled)
    setRawPlacement(DEFAULT_ORU_CUSTOMIZATION.placement)
    setRawMotion(DEFAULT_ORU_CUSTOMIZATION.motion)
    setRawSize(DEFAULT_ORU_CUSTOMIZATION.size)
    setRawAccessory(DEFAULT_ORU_CUSTOMIZATION.accessory)
    setRawTint(DEFAULT_ORU_CUSTOMIZATION.tint)
  }, [setEnabled, setRawPlacement, setRawMotion, setRawSize, setRawAccessory, setRawTint])

  return {
    enabled,
    placement: sanitizeOruPlacement(rawPlacement),
    motion: sanitizeOruMotion(rawMotion),
    size: sanitizeOruSize(rawSize),
    accessory: sanitizeOruAccessory(rawAccessory),
    worn: wornOruAccessory(
      sanitizeOruAccessory(rawAccessory),
      hydrated ? resolvedTheme : null
    ),
    tint: sanitizeOruTint(rawTint),
    setEnabled,
    setPlacement,
    setMotion,
    setSize,
    setAccessory,
    setTint,
    resetAll,
  }
}
