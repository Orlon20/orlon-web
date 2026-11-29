import { EMPTY_FILTERS, type Filters } from "./discover-filters"

export const WATCHLIST_LIMIT = 6
const MAX_UNREAD = 40
const MAX_SEEN = 240
const ID = /^[0-9a-f]{16}$/
export const WATCHLIST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const CATEGORY = /^(all|jobs|internships|scholarships|grants|hackathons|startups|events|deals)$/
const LOCATION = /^(remote|hybrid|onsite)?$/
const EXPERIENCE = /^(beginner|intermediate|advanced)?$/
const DEADLINE = /^(week|month)?$/
const SORT = /^(relevance|newest|deadline|value)$/

export type WatchlistMatch = {
  id: string
  title: string
  organization: string | null
}

export type DiscoverWatchlist = {
  id: string
  filters: Filters
  unread: WatchlistMatch[]
}

export type DiscoverWatchlists = {
  items: DiscoverWatchlist[]
  checkUnavailable: boolean
}

export type WatchlistSample = {
  match: WatchlistMatch
  fingerprint: string
  publishedAt: number | null
}

export type WatchlistSnapshot = {
  revision: string
  items: WatchlistSample[]
  hasMore: boolean
}

export type StoredWatchlist = DiscoverWatchlist & {
  revision: string | null
  seen: string[]
  oldestPublishedAt: number | null
}

export function canWatchSearch(filters: Filters) {
  return Boolean(filters.q.trim() || filters.category !== "all" ||
    filters.location || filters.experience || filters.deadline || filters.region.trim())
}

export function readWatchlistFilters(value: unknown): Filters | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  const filters = { ...EMPTY_FILTERS }
  for (const key of Object.keys(filters) as (keyof Filters)[]) {
    const entry = input[key]
    if (entry === undefined) continue
    if (typeof entry !== "string") return null
    filters[key] = entry.trim().replace(/\s+/g, " ")
  }
  if (
    filters.q.length > 200 ||
    filters.region.length > 60 ||
    !CATEGORY.test(filters.category) ||
    !LOCATION.test(filters.location) ||
    !EXPERIENCE.test(filters.experience) ||
    !DEADLINE.test(filters.deadline) ||
    !SORT.test(filters.sort) ||
    !canWatchSearch(filters)
  ) return null
  return filters
}

/** Sort affects how a search opens, not which listings it watches. */
export function watchlistKey(filters: Filters) {
  return JSON.stringify([
    filters.q.trim().replace(/\s+/g, " ").toLowerCase(),
    filters.category, filters.location, filters.experience, filters.deadline,
    filters.region.trim().replace(/\s+/g, " ").toLowerCase(),
  ])
}

export function isWatchlistMatchId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value)
}

export function readWatchlistSample(value: unknown, fingerprint: (value: string) => string): WatchlistSample | null {
  if (!value || typeof value !== "object") return null
  const item = value as Record<string, unknown>
  if (!isWatchlistMatchId(item.id) || typeof item.title !== "string") return null
  const title = item.title.trim().slice(0, 160)
  if (!title) return null
  const organization = typeof item.organization === "string" ? item.organization.trim().slice(0, 120) : null
  const location = typeof item.location === "string" ? item.location.trim().slice(0, 120) : ""
  const published = typeof item.publishedAt === "string" ? Date.parse(item.publishedAt) : NaN
  return {
    match: { id: item.id, title, organization },
    fingerprint: fingerprint(JSON.stringify([title, organization ?? "", location]).toLowerCase()),
    publishedAt: Number.isFinite(published) ? published : null,
  }
}

/** Establish a quiet baseline, then keep unread launches across checks. */
export function applyWatchlistSnapshot(watchlist: StoredWatchlist, snapshot: WatchlistSnapshot): StoredWatchlist {
  if (watchlist.revision && Date.parse(snapshot.revision) <= Date.parse(watchlist.revision)) return watchlist

  const seen = new Set(watchlist.seen)
  const recent = new Set<string>()
  const unread: WatchlistMatch[] = []
  for (const item of snapshot.items) {
    const id = `id:${item.match.id}`
    const key = `key:${item.fingerprint}`
    const unseen = !seen.has(id) && !seen.has(key) && !recent.has(id) && !recent.has(key)
    // An older listing entering the bounded window as a newer one expires
    // doesn't count as new. An exhaustive prior window has no cutoff.
    const qualifies = watchlist.oldestPublishedAt === null ||
      (item.publishedAt !== null && item.publishedAt > watchlist.oldestPublishedAt)
    if (watchlist.revision && unseen && qualifies) unread.push(item.match)
    recent.add(id)
    recent.add(key)
  }

  const oldestPublishedAt = snapshot.hasMore
    ? snapshot.items.at(-1)?.publishedAt ?? null
    : null

  return {
    ...watchlist,
    revision: snapshot.revision,
    oldestPublishedAt,
    seen: [...new Set([...recent, ...seen])].slice(0, MAX_SEEN),
    unread: [...unread, ...watchlist.unread].slice(0, MAX_UNREAD),
  }
}
