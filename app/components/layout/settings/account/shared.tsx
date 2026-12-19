"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { EASE_STANDARD } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { Plus } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { useId } from "react"

export const SETTINGS_CARD = "border-(--edge) bg-foreground/[0.03] rounded-xl border"
export const SETTINGS_ACTION = "min-h-9 rounded-lg px-3.5 shadow-none pointer-coarse:min-h-11"
export const SETTINGS_DANGER_ACTION =
  "text-muted-foreground hover:text-destructive hover:bg-destructive/[0.07] min-h-9 rounded-lg px-3 shadow-none pointer-coarse:min-h-11"
export const SETTINGS_PAGE = "flex flex-col gap-6 pb-8"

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
    <div className={cn(SETTINGS_CARD, "flex flex-col items-start gap-2 p-4")}>
      <p className="text-sm font-medium">{title}</p>
      <p className="text-muted-foreground max-w-sm text-sm leading-5">{body}</p>
      {onRetry && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className={cn(SETTINGS_ACTION, "mt-1")}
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

/** A quiet inline empty state shared by the lists in Personalization and Memory. */
export function SettingsEmpty({
  icon,
  title,
  children,
}: {
  icon?: React.ReactNode
  title: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3 px-4 py-4">
      {icon && (
        <span className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        {children && (
          <p className="text-muted-foreground mt-1 text-sm leading-5">
            {children}
          </p>
        )}
      </div>
    </div>
  )
}

export function SettingsStatus({
  title,
  children,
  action,
}: {
  title: string
  children: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <div className="border-border bg-muted/35 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl border px-4 py-3.5">
      <div role="status" className="min-w-0 flex-1 basis-48">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-muted-foreground mt-1 text-sm leading-5">{children}</p>
      </div>
      {action}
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
 * A section label and a flat surface with subtle dividers between rows.
 */
export function Group({
  label,
  footer,
  index = 0,
  framed = true,
  children,
  className,
}: {
  label?: string
  footer?: React.ReactNode
  index?: number
  /** Set false for groups whose children are their own cards. */
  framed?: boolean
  children: React.ReactNode
  className?: string
}) {
  const reduceMotion = useReducedMotion()
  const labelId = useId()
  return (
    <motion.section
      aria-labelledby={label ? labelId : undefined}
      initial={reduceMotion ? false : { opacity: 0, y: 3 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.18,
        ease: EASE_STANDARD,
        delay: reduceMotion ? 0 : Math.min(index, 3) * 0.025,
      }}
      className="flex flex-col gap-2"
    >
      {label && (
        <h3
          id={labelId}
          className="text-muted-foreground px-1 text-[13px] font-medium"
        >
          {label}
        </h3>
      )}
      <div
        className={
          framed
            ? cn(
                SETTINGS_CARD,
                "divide-(--edge) flex min-w-0 flex-col divide-y overflow-hidden",
                className
              )
            : cn("flex min-w-0 flex-col", className)
        }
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
        "flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm",
        className
      )}
    >
      <span className="text-muted-foreground">{label}</span>
      <span className="flex min-w-0 max-w-full items-center gap-2 font-medium">
        {children}
      </span>
    </div>
  )
}

/** One-line form for adding a rule, detail or memory inside a Group. */
export function SettingsAddForm({
  value,
  onChange,
  onSubmit,
  placeholder,
  ariaLabel,
  maxLength,
  disabled = false,
  minLength = 3,
}: {
  value: string
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  placeholder: string
  ariaLabel: string
  maxLength: number
  disabled?: boolean
  minLength?: number
}) {
  const canAdd = !disabled && value.trim().length >= minLength
  return (
    <form
      className="flex items-center gap-2 px-4 py-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (canAdd) onSubmit(value.trim())
      }}
    >
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        maxLength={maxLength}
        disabled={disabled}
        className="bg-background h-10 min-w-0 flex-1 text-base pointer-coarse:min-h-11 md:text-sm"
      />
      <Button
        type="submit"
        variant="secondary"
        size="sm"
        className={cn(SETTINGS_ACTION, "shrink-0 gap-1.5")}
        disabled={!canAdd}
      >
        <Plus className="size-3.5" aria-hidden="true" />
        Add
      </Button>
    </form>
  )
}

/** Inline failure message with the same footprint everywhere in Settings. */
export function SettingsError({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="bg-destructive/[0.08] text-destructive rounded-lg px-3 py-2 text-[13px] leading-5"
    >
      {children}
    </p>
  )
}
