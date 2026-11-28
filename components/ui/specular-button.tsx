"use client"

import { cn } from "@/lib/utils"
import { useCallback, useRef, type CSSProperties } from "react"

/**
 * A primary button whose face catches the light under the pointer.
 *
 * The highlight is a soft radial tint that follows the cursor across the
 * button's surface. It is one CSS variable on pointer move, it never moves the
 * layout, and it is off for touch and reduced motion. Everything else about
 * the button (size, colour, focus ring, press) comes from `className`, so this
 * is a drop-in for the places that already use a primary button.
 */
export function SpecularButton({
  children,
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const host = useRef<HTMLButtonElement>(null)

  const onPointerMove = useCallback((event: React.PointerEvent) => {
    const node = host.current
    if (!node || event.pointerType !== "mouse") return
    const rect = node.getBoundingClientRect()
    node.style.setProperty("--spec-x", `${event.clientX - rect.left}px`)
    node.style.setProperty("--spec-y", `${event.clientY - rect.top}px`)
    node.style.setProperty("--spec-on", "1")
  }, [])

  const onPointerLeave = useCallback(() => {
    host.current?.style.setProperty("--spec-on", "0")
  }, [])

  return (
    <button
      ref={host}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={cn("specular-button", className)}
      style={{ "--spec-on": "0" } as CSSProperties}
      {...rest}
    >
      {children}
    </button>
  )
}
