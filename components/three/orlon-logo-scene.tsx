"use client"

import { useEffect, useRef } from "react"
import { OrlonIcon } from "@/components/icons/orlon"
import { mountOrlonLogo, type OrlonLogoInstance, type OrlonLogoOptions } from "./orlon-logo"

/**
 * Mounts the prismatic Orlon mark. The flat mark stays underneath as the
 * fallback whenever WebGL2 is unavailable, so the page never shows an empty box.
 */
export function OrlonLogoScene({
  className,
  options,
}: {
  className?: string
  options?: OrlonLogoOptions
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const fallbackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const fallback = fallbackRef.current
    let logo: OrlonLogoInstance | undefined
    try {
      logo = mountOrlonLogo(container, { maxDpr: 1.5, maxPixels: 1200000, fps: 45, clearAlpha: 0, ...options })
    } catch {
      return
    }
    // The canvas is on top of the flat mark, not instead of it.
    if (fallback) fallback.style.display = "none"
    return () => logo?.destroy()
    // The scene owns its own lifecycle; options are read once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div ref={containerRef} className={className} aria-hidden="true">
      <div ref={fallbackRef} className="absolute inset-0 grid place-items-center">
        <OrlonIcon className="text-foreground h-2/5 w-auto" />
      </div>
    </div>
  )
}
