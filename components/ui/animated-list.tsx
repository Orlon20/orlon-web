"use client"

import { cn } from "@/lib/utils"
import { Children } from "react"

/**
 * A list whose rows settle in one after another instead of all at once.
 *
 * Each child is wrapped in a span that carries the animation and its own
 * delay, so the list can be any shape: rows, cards, or mixed markup. The
 * animation is CSS, which means it also plays on the first paint of a
 * server-rendered page. Reduced-motion readers see the list immediately.
 */
export function AnimatedList({
  children,
  delay = 40,
  max = 12,
  className,
}: {
  children: React.ReactNode
  /** Milliseconds between one row and the next. */
  delay?: number
  /** Past this many rows the stagger stops growing, so a long list still feels quick. */
  max?: number
  className?: string
}) {
  return (
    <div className={className}>
      {Children.toArray(children).map((child, index) => (
        <div
          key={index}
          className="list-row-in"
          style={{ animationDelay: `${Math.min(index, max) * delay}ms` }}
        >
          {child}
        </div>
      ))}
    </div>
  )
}
