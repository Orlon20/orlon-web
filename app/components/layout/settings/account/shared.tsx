"use client"

import { Button } from "@/components/ui/button"
import { EASE_STANDARD } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { motion } from "motion/react"

export function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        {description && (
          <p className="text-muted-foreground text-xs">{description}</p>
        )}
      </div>
      {children}
    </section>
  )
}

/** A real unavailable state instead of a skeleton that never resolves. */
export function SettingsUnavailable({
  title = "Couldn't load your account",
  body = "Orlon didn't answer. Check your connection and try again.",
  onRetry,
  retrying = false,
}: {
  title?: string
  body?: string
  onRetry?: () => void
  retrying?: boolean
}) {
  return (
    <div className="bg-card border-border/60 flex flex-col items-start gap-2 rounded-2xl border px-4 py-4 shadow-xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_4px_20px_-6px_rgba(0,0,0,0.45)]">
      <p className="text-sm font-medium">{title}</p>
      <p className="text-muted-foreground max-w-sm text-xs leading-5">{body}</p>
      {onRetry && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="mt-1 rounded-full"
          onClick={onRetry}
          disabled={retrying}
        >
          {retrying ? "Trying…" : "Try again"}
        </Button>
      )}
    </div>
  )
}

/** Same footprint as loaded content so nothing shifts when data arrives. */
export function SettingsSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <div className="bg-muted h-4 w-1/3 rounded" />
          <div className="bg-muted h-1.5 rounded-full" />
        </div>
      ))}
    </div>
  )
}

export function formatDate(value: number | null) {
  if (!value) return null
  const ms = value < 1e12 ? value * 1000 : value
  return new Date(ms).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

export function initials(name: string) {
  const parts = name
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean)
  const letters =
    parts.length > 1
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`
      : name.trim()[0]
  return (letters || "?").toUpperCase()
}

/**
 * Settings' grouped look: a small label over an inset card whose rows are
 * divided by hairlines. Groups rise in one after another.
 */
export function Group({
  label,
  footer,
  index = 0,
  children,
  className,
}: {
  label?: string
  footer?: React.ReactNode
  index?: number
  children: React.ReactNode
  className?: string
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.28,
        ease: EASE_STANDARD,
        delay: 0.04 + index * 0.05,
      }}
      className="flex flex-col gap-2"
    >
      {label && (
        <h3 className="text-muted-foreground px-1 text-[13px] font-medium">
          {label}
        </h3>
      )}
      <div
        className={cn(
          "bg-card border-border/60 divide-border/60 flex flex-col divide-y overflow-hidden rounded-2xl border shadow-xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_4px_20px_-6px_rgba(0,0,0,0.45)]",
          className
        )}
      >
        {children}
      </div>
      {footer && (
        <p className="text-muted-foreground px-1 text-xs leading-5">{footer}</p>
      )}
    </motion.section>
  )
}

/** One row in a Group: a label on the left, a value or control on the right. */
export function Row({
  label,
  children,
  className,
}: {
  label: React.ReactNode
  children?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex min-h-12 items-center justify-between gap-4 px-4 py-2.5 text-[15px]",
        className
      )}
    >
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="flex min-w-0 items-center justify-end gap-2 text-right">
        {children}
      </span>
    </div>
  )
}
