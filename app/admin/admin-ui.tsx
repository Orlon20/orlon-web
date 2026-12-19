"use client"

import { ModelIcon } from "@/components/common/model-icon"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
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
    <div className="flex flex-wrap items-end justify-between gap-4 pb-0.5">
      <div className="min-w-0">
        <h1 className="text-[22px] leading-7 font-medium tracking-[-0.01em]">
          {title}
        </h1>
        {description && (
          <p className="text-muted-foreground mt-1 max-w-prose text-[13px] leading-5">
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
        "border-border/60 bg-card min-w-0 overflow-hidden rounded-xl border",
        className
      )}
    >
      {(title || action) && (
        <header className="border-border/50 bg-background/25 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-3 sm:px-5">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">
                {title}
              </h2>
            )}
            {hint && (
              <p className="text-muted-foreground mt-0.5 text-xs leading-4.5">
                {hint}
              </p>
            )}
          </div>
          {action}
        </header>
      )}
      <div className={cn(flush ? "" : "p-4 sm:p-5", bodyClassName)}>{children}</div>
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
      <span className="text-muted-foreground text-[11px] font-medium">New</span>
    )
  }
  const rounded = Math.round(value)
  if (Math.abs(rounded) < 1) {
    return (
      <span className="text-muted-foreground inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums">
        <Minus aria-hidden className="size-3" strokeWidth={2} />
        0% {label && <span className="sr-only">{label}</span>}
      </span>
    )
  }
  const up = rounded > 0
  const good = inverse ? !up : up
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums",
        good ? "text-success" : "text-destructive"
      )}
      title={label}
    >
      <Icon aria-hidden className="size-3" strokeWidth={2} />
      {up ? "+" : "−"}{Math.abs(rounded)}%
      {label && <span className="sr-only"> {label}</span>}
    </span>
  )
}

export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  href,
  delta,
  inverse,
  compareLabel,
}: {
  label: string
  value: string
  hint?: string
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>
  href?: string
  delta?: number | null
  inverse?: boolean
  compareLabel?: string
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs font-medium">
          {label}
        </p>
        {Icon ? (
          <span className="bg-muted/70 text-muted-foreground/85 group-hover:text-foreground grid size-6.5 shrink-0 place-items-center rounded-lg transition-colors">
            <Icon className="size-3.5" strokeWidth={1.8} />
          </span>
        ) : href ? (
          <ChevronRight
            className="text-muted-foreground/50 group-hover:text-foreground size-3.5 shrink-0 transition-colors"
            strokeWidth={1.8}
          />
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <p className="text-[22px] leading-none font-semibold tracking-tight tabular-nums">
          {value}
        </p>
        {delta !== undefined && (
          <Delta value={delta} inverse={inverse} label={compareLabel} />
        )}
      </div>
      {hint && (
        <p className="text-muted-foreground mt-1.5 text-xs leading-4 break-words">
          {hint}
        </p>
      )}
    </>
  )

  const shell = cn(
    "border-border/60 bg-card h-full min-w-0 rounded-xl border",
    href &&
      "hover:border-border hover:bg-accent/70 group transition-[background-color,border-color] duration-(--duration-hover)"
  )

  return (
    <div className={shell}>
      {href ? (
        <Link
          href={href}
          className="focus-visible:ring-ring block h-full rounded-xl p-3.5 outline-none focus-visible:ring-[3px] focus-visible:ring-inset sm:p-4"
        >
          {body}
        </Link>
      ) : (
        <div className="p-3.5 sm:p-4">{body}</div>
      )}
    </div>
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
      className="border-border/65 bg-muted/40 inline-flex h-9 items-center rounded-full border p-0.5 max-md:h-auto pointer-coarse:h-auto"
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
            "focus-visible:ring-ring h-7.5 rounded-full px-3 text-xs font-medium tabular-nums transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] max-md:min-h-11 pointer-coarse:min-h-11",
            value === range
              ? "bg-selected text-foreground shadow-xs"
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
    return <p className="text-muted-foreground py-2 text-xs">{empty}</p>
  }
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label}>
          <div className="flex items-baseline justify-between gap-2 text-xs">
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
  const title = typeof value === "string" || typeof value === "number" ? String(value) : undefined
  return (
    <div className="border-border/40 flex items-baseline justify-between gap-3 border-b py-2 text-xs last:border-0">
      <span className="text-muted-foreground min-w-0">{label}</span>
      <span
        className="min-w-0 truncate text-right font-medium tabular-nums"
        title={title ?? hint}
      >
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
      <div className="border-border/60 bg-card rounded-xl border px-5 py-10 text-center">
        <span className="bg-accent text-muted-foreground mx-auto grid size-10 place-items-center rounded-full">
          <ChevronRight className="size-4" strokeWidth={1.8} />
        </span>
        <p className="mt-3 text-sm font-medium">
          This section isn’t in your access
        </p>
        <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-[13px] leading-5">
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
        size === "xs" ? "size-6" : size === "lg" ? "size-12" : "size-8 pointer-coarse:size-11",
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
        "inline-flex h-5.5 max-w-full min-w-0 items-center gap-1 truncate rounded-full border px-2 text-[11px] font-medium whitespace-nowrap",
        tone === "danger"
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          : tone === "warning"
            ? "border-warning/35 bg-warning/10 text-warning"
            : tone === "success"
              ? "border-success/30 bg-success/10 text-success"
              : "border-border/65 bg-muted/45 text-muted-foreground",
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
  const hasEmptyOption = options.some((option) => option.value === "")
  const mapped = value === "" ? (hasEmptyOption ? EMPTY_SELECT : "") : value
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
          "border-border/70 bg-background h-8 w-full rounded-lg px-2.5 text-[12px] shadow-none max-md:min-h-11 pointer-coarse:min-h-11 pointer-coarse:text-base",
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
            className="text-[12px] pointer-coarse:text-base"
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function adminLogoSlug(model: {
  id: string
  logo?: string
  provider?: string
}): string {
  const direct = model.logo?.trim().toLowerCase()
  if (direct && direct !== "cloudflare" && /^[a-z0-9][a-z0-9-]{1,39}$/.test(direct)) {
    return direct
  }
  const id = model.id
    .trim()
    .toLowerCase()
    .replace(/^(?:gpurouter|martllm|tokenrouter):/, "")
  if (id.startsWith("cloudflare/@cf/")) {
    const cfOrg = id.slice("cloudflare/@cf/".length).split("/")[0]
    if (cfOrg && /^[a-z0-9][a-z0-9-]{1,39}$/.test(cfOrg)) return cfOrg
  }
  const prefix = id.includes("/") ? id.split("/")[0] : ""
  if (prefix && /^[a-z0-9][a-z0-9-]{1,39}$/.test(prefix)) return prefix
  if (/^mistral|^ministral|^codestral|^devstral|^pixtral/.test(id)) return "mistralai"
  const prov = model.provider?.trim().toLowerCase()
  if (
    prov &&
    prov !== "gpu-router" &&
    prov !== "martllm" &&
    prov !== "tokenrouter" &&
    /^[a-z0-9][a-z0-9-]{1,39}$/.test(prov)
  ) {
    return prov
  }
  return direct || "orlon"
}

export function AdminModelIcon({
  model,
  className,
}: {
  model: { id: string; name: string; logo?: string; provider?: string }
  className?: string
}) {
  const slug = adminLogoSlug(model)
  return (
    <ModelIcon
      model={{
        name: model.name,
        icon: slug,
        iconUrl: slug !== "orlon" ? `/api/orlon/logo/${slug}` : undefined,
      }}
      className={cn("size-4.5 shrink-0", className)}
    />
  )
}
