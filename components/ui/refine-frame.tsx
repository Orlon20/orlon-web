"use client"

import { cn } from "@/lib/utils"
import { useCallback, useRef, type CSSProperties } from "react"

/**
 * A card whose edge catches the light under the pointer.
 *
 * A single hairline, brighter where the pointer is and fading around the
 * border, is the difference between a flat rectangle and a surface with an
 * edge. It is one CSS variable updated on pointer move, no animation frame
 * loop, and it is skipped entirely for touch and reduced-motion readers.
 *
 * Pass `as` to keep the element you need (a section, a link, an article).
 */
export function RefineFrame({
  children,
  className,
  as: Tag = "div",
  ...rest
}: {
  children: React.ReactNode
  className?: string
  as?: "div" | "section" | "article" | "li"
} & React.HTMLAttributes<HTMLElement>) {
  const host = useRef<HTMLElement>(null)

  const onPointerMove = useCallback((event: React.PointerEvent) => {
    const node = host.current
    if (!node || event.pointerType !== "mouse") return
    const rect = node.getBoundingClientRect()
    node.style.setProperty("--refine-x", `${event.clientX - rect.left}px`)
    node.style.setProperty("--refine-y", `${event.clientY - rect.top}px`)
    node.style.setProperty("--refine-on", "1")
  }, [])

  const onPointerLeave = useCallback(() => {
    host.current?.style.setProperty("--refine-on", "0")
  }, [])

  return (
    <Tag
      // The ref is the same element type in every branch; cast once here
      // rather than repeating it at each call site.
      ref={host as React.RefObject<never>}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={cn("refine-frame", className)}
      style={{ "--refine-on": "0" } as CSSProperties}
      {...rest}
    >
      {children}
    </Tag>
  )
}
