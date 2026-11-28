"use client"

import { cn } from "@/lib/utils"
import { useEffect, useRef, useState } from "react"

/**
 * A number that counts up to its value instead of appearing at once.
 *
 * The count runs once, the first time the number is on screen, and it is
 * skipped entirely for readers who ask for reduced motion. Values that are
 * not finite (a dash for "no data") are shown as they are.
 */
export function Counter({
  value,
  duration = 900,
  format = (next: number) => String(Math.round(next)),
  className,
}: {
  value: number | null | undefined
  /** How long the count takes, in milliseconds. */
  duration?: number
  format?: (value: number) => string
  className?: string
}) {
  const target = Number(value)
  const finite = Number.isFinite(target)
  const [shown, setShown] = useState(finite ? target : 0)
  const element = useRef<HTMLSpanElement>(null)
  const played = useRef(false)

  useEffect(() => {
    if (!finite) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(target)
      return
    }
    const node = element.current
    if (!node) return
    let frame = 0
    const start = () => {
      if (played.current) return
      played.current = true
      const began = performance.now()
      const from = 0
      const step = (now: number) => {
        const progress = Math.min(1, (now - began) / duration)
        // Ease out: fast at first, settling onto the value.
        const eased = 1 - Math.pow(1 - progress, 3)
        setShown(from + (target - from) * eased)
        if (progress < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        start()
      },
      { threshold: 0.4 }
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [duration, finite, target])

  return (
    <span ref={element} className={cn("tabular-nums", className)}>
      {finite ? format(shown) : "—"}
    </span>
  )
}
