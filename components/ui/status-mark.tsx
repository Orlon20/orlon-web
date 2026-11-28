"use client"

import { cn } from "@/lib/utils"

const TONE = {
  live: "bg-success",
  busy: "bg-warning",
  down: "bg-destructive",
  idle: "bg-muted-foreground/50",
} as const

export type StatusTone = keyof typeof TONE

/**
 * A small status mark: a dot, an optional soft ring that breathes while the
 * state is live, and a label. The ring is CSS-only and stops for readers who
 * ask for reduced motion, so it costs nothing and never fights a repaint.
 */
export function StatusMark({
  tone = "live",
  label,
  pulse,
  className,
}: {
  tone?: StatusTone
  label?: React.ReactNode
  /** Breathe the ring. On by default for a live state. */
  pulse?: boolean
  className?: string
}) {
  const breathing = pulse ?? tone === "live"
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span aria-hidden className="relative grid size-1.5 shrink-0 place-items-center">
        {breathing && (
          <span
            className={cn(
              "status-mark-ring absolute size-1.5 rounded-full",
              TONE[tone]
            )}
          />
        )}
        <span className={cn("size-1.5 rounded-full", TONE[tone])} />
      </span>
      {label && <span className="truncate">{label}</span>}
    </span>
  )
}
