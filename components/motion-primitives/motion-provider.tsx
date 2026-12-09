"use client"

import {
  readDeviceValue,
  useDeviceValue,
} from "@/lib/user-preference-store/device-values"
import { MotionConfig } from "motion/react"
import { useEffect } from "react"

/**
 * Makes every Motion animation honour "reduce motion", from the device or
 * from Settings > Appearance, and keeps the accessibility choices on <html>
 * (set before paint by the layout's early script) in step with Settings.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [reduce] = useDeviceValue("reduce-motion")
  const [textSize] = useDeviceValue("text-size")

  // Reads storage, not the hook values: during hydration those are briefly
  // the server's empty defaults, which would strip what the early script set.
  useEffect(() => {
    const root = document.documentElement
    if (readDeviceValue("reduce-motion") === "on")
      root.dataset.reduceMotion = "on"
    else delete root.dataset.reduceMotion
    const size = readDeviceValue("text-size")
    if (size === "large" || size === "larger") root.dataset.textSize = size
    else delete root.dataset.textSize
  }, [reduce, textSize])

  return (
    <MotionConfig reducedMotion={reduce === "on" ? "always" : "user"}>
      {children}
    </MotionConfig>
  )
}
