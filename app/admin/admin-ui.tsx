"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Counter } from "@/components/ui/counter"
import { RefineFrame } from "@/components/ui/refine-frame"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ADMIN_RANGES, type AdminRange } from "@/lib/admin/analytics"
import { avatarOf, initialsOf } from "@/lib/admin/format"
import type { AdminUser } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { ArrowDownRight, ArrowUpRight, ChevronRight, Minus } from "lucide-react"
import Link from "next/link"

export function PageHead({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[26px] leading-8 font-semibold tracking-tight">{title}</h1>
        {description && (
          <p className="text-muted-foreground mt-1 max-w-prose text-sm leading-5">
            {description}
          </p>
        )}
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      )}
    </div>
  )
}

export function Panel({
  title,
  hint,
  action,
  children,
  className,
  bodyClassName,
  flush = false,
}: {
  title?: string
  hint?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
  bodyClassName?: string
  flush?: boolean
}) {
  return (
    <section
      className={cn(
        "border-border/65 bg-card min-w-0 overflow-hidden rounded-2xl border shadow-xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_4px_20px_-6px_rgba(0,0,0,0.45)]",
        className
      )}
    >
      {(title || action) && (
        <header className="border-border/50 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-3">
          <div className="min-w-0">
            {title && (
              <h2 className="text-sm font-semibold">
                {title}
              </h2>
            )}
            {hint && (
              <p className="text-muted-foreground mt-0.5 text-xs leading-4">
                {hint}
              </p>
            )}
          </div>
          {action}
        </header>
      )}
      <div className={cn(flush ? "" : "p-4", bodyClassName)}>{children}</div>
    </section>
  )
}

export function Delta({
  value,
  inverse = false,
  label,
}: {
  value: number | null
  inverse?: boolean
  label?: string
}) {
  if (value === null) {
    return (
      <span className="text-muted-foreground text-[10px] font-medium">New</span>
    )
  }
  const rounded = Math.round(value)
  if (Math.abs(rounded) < 1) {
    return (
      <span className="text-muted-foreground inline-flex items-center gap-0.5 text-[10px] font-medium tabular-nums">
        <Minus className="size-3" strokeWidth={2} />
        {label ?? "flat"}
      </span>
    )
  }
  const up = rounded > 0
  const good = inverse ? !up : up
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-[10px] font-medium tabular-nums",
        good ? "text-success" : "text-destructive"
      )}
      title={label}
    >
      <Icon className="size-3" strokeWidth={2} />
      {Math.abs(rounded)}%
    </span>
  )
}

export function StatTile({
  label,
  value,
  count,
  formatCount,
  hint,
  icon: Icon,
  href,
  delta,
  inverse,
  compareLabel,
}: {
  label: string
  value: string
  /** When given, the number counts up instead of appearing at once. */
  count?: number | null
  formatCount?: (value: number) => string
  hint?: string
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>
  href?: string
  delta?: number | null
  inverse?: boolean
  compareLabel?: string
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-muted-foreground text-xs font-medium">
          {label}
        </p>
        {Icon ? (
          <Icon
            className="text-muted-foreground/70 size-3.5 shrink-0"
            strokeWidth={1.8}
          />
        ) : href ? (
          <ChevronRight
            className="text-muted-foreground/50 size-3.5 shrink-0"
            strokeWidth={1.8}
          />
        ) : null}
      </div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <p className="text-[22px] leading-none font-semibold tracking-tight tabular-nums">
          {typeof count === "number" ? (
            <Counter value={count} format={formatCount} />
          ) : (
            value
          )}
        </p>
        {delta !== undefined && (
          <Delta value={delta} inverse={inverse} label={compareLabel} />
        )}
      </div>
      {hint && (
        <p className="text-muted-foreground mt-1 text-xs leading-4 break-words">
          {hint}
        </p>
      )}
    </>
  )

  // The same lit edge the rest of Orlon's cards use, so a console tile does
  // not feel like a different product. The focus ring stays on the link, which
  // is the element that actually takes focus.
  const shell = cn(
    "border-border/60 bg-card h-full min-w-0 rounded-xl border",
    href && "hover:bg-accent group transition-colors duration-(--duration-hover)"
  )

  return (
    <RefineFrame className={shell}>
      {href ? (
        <Link
          href={href}
          className="focus-visible:ring-ring block h-full rounded-xl p-3 outline-none focus-visible:ring-[3px] focus-visible:ring-inset sm:p-4"
        >
          {body}
        </Link>
      ) : (
        <div className="p-3 sm:p-4">{body}</div>
      )}
    </RefineFrame>
  )
}

export function RangePicker({
  value,
  onChange,
}: {
  value: AdminRange
  onChange: (value: AdminRange) => void
}) {
  return (
    <div
      className="border-border/60 bg-card inline-flex h-9 items-center rounded-full border p-0.5"
      role="group"
      aria-label="Date range"
    >
      {ADMIN_RANGES.map((range) => (
        <button
          key={range}
          type="button"
          onClick={() => onChange(range)}
          aria-pressed={value === range}
          className={cn(
            "focus-visible:ring-ring h-7 rounded-full px-3 text-xs font-medium tabular-nums transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]",
            value === range
              ? "bg-selected text-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {range}d
        </button>
      ))}
    </div>
  )
}

export function BarList({
  items,
  format = (value: number) => value.toLocaleString(),
  tone = "default",
  empty = "Nothing in this period.",
}: {
  items: Array<{ label: string; value: number; detail?: string }>
  format?: (value: number) => string
  tone?: "default" | "danger" | "warning"
  empty?: string
}) {
  const max = Math.max(1, ...items.map((item) => item.value))
  if (!items.length) {
    return <p className="text-muted-foreground py-2 text-[11px]">{empty}</p>
  }
  return (
    <div className="space-y-2.5">
      {items.map((item) => (
        <div key={item.label}>
          <div className="flex items-baseline justify-between gap-2 text-[11px]">
            <span className="min-w-0 truncate">{item.label}</span>
            <span className="text-muted-foreground shrink-0 tabular-nums">
              {item.detail ?? format(item.value)}
            </span>
          </div>
          <div className="bg-muted mt-1 h-1.5 overflow-hidden rounded-full">
            <div
              className={cn(
                "h-full rounded-full",
                tone === "danger"
                  ? "bg-destructive/75"
                  : tone === "warning"
                    ? "bg-warning/80"
                    : "bg-foreground/70"
              )}
              style={{
                width: `${item.value ? Math.max(2, (item.value / max) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

export function KeyValue({
  label,
  value,
  hint,
}: {
  label: string
  value: React.ReactNode
  hint?: string
}) {
  return (
    <div className="border-border/40 flex items-baseline justify-between gap-3 border-b py-1.5 text-[11px] last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-right font-medium tabular-nums">
        {value}
      </span>
      {hint ? <span className="sr-only">{hint}</span> : null}
    </div>
  )
}

export function SectionLocked({
  title,
  detail,
  children,
}: {
  title: string
  detail: string
  children?: React.ReactNode
}) {
  return (
    <div className="space-y-4">
      <PageHead title={title} />
      <div className="border-border/60 bg-card rounded-lg border px-4 py-8 text-center">
        <span className="bg-accent text-muted-foreground mx-auto grid size-9 place-items-center rounded-full">
          <ChevronRight className="size-4" strokeWidth={1.8} />
        </span>
        <p className="mt-3 text-[13px] font-medium">
          This section isn’t in your access
        </p>
        <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-[11px] leading-5">
          {detail}
        </p>
        {children && <div className="mt-4 flex justify-center">{children}</div>}
      </div>
    </div>
  )
}

export function UserAvatar({
  user,
  size = "sm",
  className,
}: {
  user: AdminUser
  size?: "xs" | "sm" | "lg"
  className?: string
}) {
  const avatar = avatarOf(user)
  return (
    <Avatar
      className={cn(
        size === "xs" ? "size-6" : size === "lg" ? "size-12" : "size-8",
        className
      )}
    >
      {avatar.image && (
        <AvatarImage
          src={avatar.image}
          alt=""
          className="object-cover"
          referrerPolicy="no-referrer"
        />
      )}
      <AvatarFallback
        className={cn(
          "font-semibold",
          size === "xs"
            ? "text-[9px]"
            : size === "lg"
              ? "text-sm"
              : "text-[10px]",
          avatar.color ? "text-white" : "bg-foreground text-background"
        )}
        style={avatar.color ? { backgroundColor: avatar.color } : undefined}
      >
        {initialsOf(avatar.name)}
      </AvatarFallback>
    </Avatar>
  )
}

export function Chip({
  children,
  tone = "default",
  className,
}: {
  children: React.ReactNode
  tone?: "default" | "danger" | "warning" | "success"
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-full border px-1.5 text-[10px] font-medium whitespace-nowrap",
        tone === "danger"
          ? "border-destructive/30 text-destructive"
          : tone === "warning"
            ? "border-warning/40 text-warning"
            : tone === "success"
              ? "border-success/30 text-success"
              : "border-border/60 text-muted-foreground",
        className
      )}
    >
      {children}
    </span>
  )
}

const EMPTY_SELECT = "__orlon_empty__"

/** Orlon-styled select dropdown for admin forms and filters (replaces native OS <select>). */
export function AdminSelect({
  value,
  onValueChange,
  options,
  disabled,
  className,
  placeholder,
  "aria-label": ariaLabel,
}: {
  value: string
  onValueChange: (value: string) => void
  options: readonly { value: string; label: string }[]
  disabled?: boolean
  className?: string
  placeholder?: string
  "aria-label"?: string
}) {
  const mapped = value === "" ? EMPTY_SELECT : value
  return (
    <Select
      value={mapped}
      onValueChange={(next) =>
        onValueChange(next === EMPTY_SELECT ? "" : next)
      }
      disabled={disabled}
    >
      <SelectTrigger
        size="sm"
        aria-label={ariaLabel}
        className={cn(
          "border-border/70 bg-background h-8 w-full rounded-lg px-2.5 text-[12px] shadow-none",
          className
        )}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem
            key={option.value || EMPTY_SELECT}
            value={option.value === "" ? EMPTY_SELECT : option.value}
            className="text-[12px]"
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
