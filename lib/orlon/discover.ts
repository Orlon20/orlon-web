"use client"

import { fetchClient } from "@/lib/fetch"

/** Shapes returned by Orlon's Discover worker (card() / detail() / home()). */

export type Compensation = {
  amount?: number
  min?: number
  max?: number
  period?: "hour" | "day" | "week" | "month" | "year" | null
  kind?: string
} | null

export type Opportunity = {
  id: string
  title: string
  organization: string | null
  category: string
  summary: string | null
  location: string | null
  remoteType: "remote" | "hybrid" | "onsite" | null
  compensation: Compensation
  currency: string | null
  compensationText: string | null
  experience: string | null
  employment: string[] | string | null
  eligibility: string[]
  deadline: string | null
  startsAt: string | null
  endsAt: string | null
  publishedAt: string | null
  applicationUrl: string | null
  sourceUrl: string | null
  sourceName: string | null
  hasLogo: boolean
  tags: string[]
  reasons?: string[]
}

export type OpportunityDetail = Opportunity & {
  description?: string | null
  status: "open" | "expired"
  source: { name: string | null; homepage: string | null }
  extraLinks: { label: string; url: string }[]
}

export type Category = {
  id: string
  label: string
  count: number
  note: string | null
}

export type SearchResult = {
  items: Opportunity[]
  total: number
  page: number
  hasMore: boolean
  relaxed?: boolean
  warming?: boolean
  message?: string
  readAs?: string
  softened?: boolean
  unmet?: string[]
  uncovered?: { category: string; note: string }[]
}

export type HomeFeed = {
  warming?: boolean
  message?: string
  forYou: { personalized: boolean; items: Opportunity[] }
  trending: Opportunity[]
  closingSoon: Opportunity[]
  newest: Opportunity[]
  total: number
}

/**
 * The person's Discover profile, exactly as the worker stores it (its
 * cleanPrefs drops anything else). Fields this app doesn't edit are kept
 * and sent back unchanged.
 */
export type DiscoverPrefs = {
  interests: string[]
  skills: string[]
  goals: string
  education: "high-school" | "undergraduate" | "graduate" | "not-student" | null
  categories: string[]
  remote: "remote" | "hybrid" | "onsite" | null
  region: string | null
  language: string | null
  experience: "beginner" | "intermediate" | "advanced" | null
  ageBand: "minor" | "adult" | null
  age: number | null
  cost: "free" | null
  chatsOptIn: boolean
  paused: boolean
  minPay: number | null
}

export const EMPTY_PREFS: DiscoverPrefs = {
  interests: [],
  skills: [],
  goals: "",
  education: null,
  categories: [],
  remote: null,
  region: null,
  language: null,
  experience: null,
  ageBand: null,
  age: null,
  cost: null,
  chatsOptIn: false,
  paused: false,
  minPay: null,
}

/** Whether a profile would personalise anything (mirrors the worker). */
export function prefsActive(p: DiscoverPrefs | null | undefined) {
  return Boolean(
    p &&
      !p.paused &&
      (p.interests.length ||
        p.skills.length ||
        p.goals.trim() ||
        p.categories.length ||
        p.remote ||
        p.region ||
        p.experience ||
        p.education ||
        p.minPay ||
        p.ageBand ||
        p.age ||
        p.cost)
  )
}

export class DiscoverError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string
  ) {
    super(message)
  }
}

const BASE = "/api/orlon/discover"

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response =
    init?.method && init.method !== "GET"
      ? await fetchClient(`${BASE}${path}`, init)
      : await fetch(`${BASE}${path}`, { cache: "no-store", ...init })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const error = data?.error
    const message =
      typeof error === "string"
        ? error
        : error?.message || "Discover couldn't load. Try again."
    const code = typeof data?.code === "string" ? data.code : error?.code
    throw new DiscoverError(message, response.status, code)
  }
  return data as T
}

export type Filters = {
  category: string
  q: string
  location: string
  experience: string
  deadline: string
  sort: string
  region: string
}

export const EMPTY_FILTERS: Filters = {
  category: "all",
  q: "",
  location: "",
  experience: "",
  deadline: "",
  sort: "relevance",
  region: "",
}

export function hasRefinements(f: Filters) {
  return Boolean(
    f.location ||
      f.experience ||
      f.deadline ||
      f.region ||
      f.sort !== "relevance"
  )
}

function body(f: Filters, page: number, size = 12) {
  const out: Record<string, string> = { page: String(page), size: String(size) }
  if (f.category !== "all") out.category = f.category
  if (f.q.trim()) out.q = f.q.trim()
  if (f.location) out.location = f.location
  if (f.experience) out.experience = f.experience
  if (f.deadline) out.deadline = f.deadline
  if (f.region.trim()) out.region = f.region.trim()
  if (f.sort !== "relevance") out.sort = f.sort
  return out
}

export const discoverApi = {
  categories: () => request<{ categories: Category[] }>("/categories"),
  home: () => request<HomeFeed>("/home"),
  // Plain-language queries go through the worker's understanding step;
  // everything else is a structured search.
  search: (f: Filters, page = 1, size = 12) =>
    request<SearchResult>(f.q.trim() ? "/understand" : "", {
      method: "POST",
      body: JSON.stringify(body(f, page, size)),
    }),
  item: (id: string) => request<OpportunityDetail>(`/item/${id}`),
  location: () =>
    request<{ city: string; region: string; country: string }>("/location"),
  saved: () => request<{ items: Opportunity[] }>("/saved"),
  save: (id: string) =>
    request<{ saved: boolean }>("/saved", {
      method: "POST",
      body: JSON.stringify({ id }),
    }),
  unsave: (id: string) =>
    request<{ saved: boolean }>(`/saved/${id}`, { method: "DELETE" }),
  preferences: () =>
    request<{ preferences: DiscoverPrefs }>("/preferences").then((r) => ({
      ...EMPTY_PREFS,
      ...r.preferences,
    })),
  savePreferences: (prefs: DiscoverPrefs) =>
    request<{ preferences: DiscoverPrefs }>("/preferences", {
      method: "PUT",
      body: JSON.stringify(prefs),
    }).then((r) => ({ ...EMPTY_PREFS, ...r.preferences })),
  clearPreferences: () =>
    request<{ preferences: DiscoverPrefs }>("/preferences", {
      method: "DELETE",
    }).then((r) => ({ ...EMPTY_PREFS, ...r.preferences })),
}

export const logoUrl = (id: string) => `${BASE}/logo/${id}`

// ---- Presentation helpers: only format what the listing states. ----

const PERIOD: Record<string, string> = {
  hour: "hr",
  day: "day",
  week: "wk",
  month: "mo",
  year: "yr",
}

export function payLabel(o: Opportunity): string | null {
  if (o.compensationText) return o.compensationText
  const c = o.compensation
  if (!c) return null
  const money = (n: number) =>
    new Intl.NumberFormat(undefined, {
      style: o.currency ? "currency" : "decimal",
      currency: o.currency || undefined,
      // Whole amounts read as "$100", not "$100.00".
      maximumFractionDigits: n >= 1000 || Number.isInteger(n) ? 0 : 2,
      notation: n >= 100_000 ? "compact" : "standard",
    }).format(n)
  const per = c.period ? `/${PERIOD[c.period] ?? c.period}` : ""
  // The worker states a range as min–max, or as amount up to max.
  const low = c.min || c.amount
  if (low && c.max && low !== c.max)
    return `${money(low)}–${money(c.max)}${per}`
  const value = c.max || c.amount || c.min
  return value ? `${money(value)}${per}` : null
}

export type MoneyKind = "pay" | "prize" | "grant"

/**
 * What a listed amount is: a competition prize is never shown as pay, and a
 * grant is funding. Uses the worker's own markers (compensation.kind and the
 * grants category); the amount text itself is unchanged.
 */
export function moneyInfo(
  o: Opportunity
): { kind: MoneyKind; text: string } | null {
  const amount = payLabel(o)
  if (!amount) return null
  if (o.compensation?.kind === "prize") {
    return {
      kind: "prize",
      text: /prize/i.test(amount) ? amount : `${amount} in prizes`,
    }
  }
  if (o.category === "grants") {
    return {
      kind: "grant",
      text: /fund|grant|award/i.test(amount) ? amount : `${amount} funding`,
    }
  }
  return { kind: "pay", text: amount }
}

export function placeLabel(o: Opportunity): string | null {
  // Some sources shout ("REMOTE"); show the same word in sentence case.
  if (
    o.location &&
    /^(remote|anywhere|worldwide|online)$/i.test(o.location.trim())
  ) {
    const word = o.location.trim().toLowerCase()
    return word.charAt(0).toUpperCase() + word.slice(1)
  }
  const remote =
    o.remoteType === "remote"
      ? "Remote"
      : o.remoteType === "hybrid"
        ? "Hybrid"
        : null
  if (
    o.location &&
    remote &&
    !o.location.toLowerCase().includes(remote.toLowerCase())
  ) {
    return `${o.location} · ${remote}`
  }
  return o.location || remote
}

export function dateLabel(o: Opportunity, now = Date.now()): string | null {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    })
  if (o.deadline) {
    const days = Math.ceil((Date.parse(o.deadline) - now) / 86_400_000)
    if (days < 0) return "Closed"
    if (days <= 7) return days <= 1 ? "Closes today" : `Closes in ${days} days`
    return `Closes ${fmt(o.deadline)}`
  }
  if (o.startsAt) return `Starts ${fmt(o.startsAt)}`
  return null
}

export function initialsOf(name: string | null) {
  const words = (name || "?").trim().split(/\s+/).filter(Boolean)
  return ((words[0]?.[0] || "?") + (words[1]?.[0] || "")).toUpperCase()
}
