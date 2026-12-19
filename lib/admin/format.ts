import type { AdminDay, AdminPlan, AdminUser } from "./types"

export function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—"
  }
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
    value
  )
}

export function formatMoney(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—"
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: value < 1 ? 3 : 2,
    maximumFractionDigits: value < 1 ? 3 : 2,
  }).format(value)
}

export function formatPercent(value: number | null | undefined, of?: number) {
  if (!of || value === null || value === undefined) return "—"
  return `${Math.round((value / of) * 100)}%`
}

/**
 * Admin payloads are mixed: some times arrive in epoch seconds and others in
 * milliseconds (the account UI already normalizes the same way). Treat values
 * below 1e12 as seconds so 1970 dates and "Just now" cannot appear.
 */
export function toMs(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null
  }
  const ms = new Date(value < 1e12 ? value * 1000 : value).getTime()
  return Number.isFinite(ms) ? ms : null
}

export function csvDate(value: number | null | undefined) {
  const ms = toMs(value)
  return ms ? new Date(ms).toISOString().slice(0, 10) : ""
}

export function formatDate(value: number | null | undefined) {
  const ms = toMs(value)
  if (!ms) return "—"
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(ms))
}

export function formatDateTime(value: number | null | undefined) {
  const ms = toMs(value)
  if (!ms) return "—"
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(ms))
}

export function formatMs(value: number | null | undefined) {
  if (!value) return "—"
  if (value >= 8000) return "8s+"
  if (value >= 1000) return `${(value / 1000).toFixed(1)}s`
  return `${Math.round(value)} ms`
}

export function formatAgo(value: number | null | undefined) {
  const ms = toMs(value)
  if (!ms) return "Never"
  const seconds = Math.max(0, Math.round((Date.now() - ms) / 1000))
  if (seconds < 60) return "Just now"
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days}d ago`
  return formatDate(ms)
}

export function requestsIn(day: AdminDay | undefined) {
  if (!day?.req) return 0
  return Object.values(day.req).reduce((sum, count) => sum + (count || 0), 0)
}

export function planOf(user: AdminUser): AdminPlan {
  const raw: string | null | undefined = user.plan
  const active = raw === "go" ? "plus" : raw
  if (active !== "plus" && active !== "pro") return "free"
  const until = toMs(user.planUntil)
  if (until && until <= Date.now()) return "free"
  return active
}

export function isSuspended(user: AdminUser) {
  const until = toMs(user.suspendedUntil)
  return Boolean(user.suspended && (!until || until > Date.now()))
}

/** How they sign in, in the order the account linked them. */
export function signInMethods(user: AdminUser): string[] {
  const raw = user.providers
  const list = Array.isArray(raw) ? raw : raw ? Object.keys(raw) : []
  const label: Record<string, string> = {
    google: "Google",
    github: "GitHub",
    microsoft: "Microsoft",
  }
  return list
    .filter((provider) => typeof provider === "string" && provider)
    .map((provider) => label[provider] ?? provider)
    .slice(0, 3)
}

/** The two-letter country Cloudflare reported, shown as a region code. */
export function countryOf(user: AdminUser) {
  const code = (user.country || "").toUpperCase()
  return /^[A-Z]{2}$/.test(code) ? code : null
}

/** The name a person chose, then their provider name, then their username. */
export function displayName(user: AdminUser) {
  return (
    user.profile?.name?.trim() ||
    user.googleProfile?.name?.trim() ||
    user.name?.trim() ||
    user.username
  )
}

/** Their uploaded photo, then their Google photo. */
export function avatarOf(user: AdminUser) {
  return {
    image: user.profile?.image || user.googleProfile?.image || null,
    color: /^#[0-9a-f]{6}$/i.test(user.profile?.color || "")
      ? (user.profile?.color as string)
      : null,
    name: displayName(user),
  }
}

export function initialsOf(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts.at(-1)?.[0] ?? ""}`.toUpperCase()
  }
  return (parts[0]?.slice(0, 2) || "?").toUpperCase()
}

export function providerList(value: AdminUser["providers"]) {
  if (Array.isArray(value)) return value
  if (value && typeof value === "object") return Object.keys(value)
  return []
}

export const PLAN_LABEL: Record<AdminPlan, string> = {
  free: "Free",
  plus: "Plus",
  pro: "Pro",
}

export function modelRows(day: AdminDay | undefined) {
  if (!day?.models) return []
  return Object.entries(day.models)
    .map(([id, value]) => ({
      id,
      name: id.replace("cloudflare/@cf/", ""),
      requests: value.n || 0,
      errors: value.err || 0,
    }))
    .sort((a, b) => b.requests - a.requests)
}

/**
 * One CSV field. Names and emails are typed by the people signing up, and a
 * spreadsheet runs a field that starts with =, +, - or @ as a formula, so
 * those are kept as plain text.
 */
export function csvCell(value: unknown) {
  const text = String(value ?? "")
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}
