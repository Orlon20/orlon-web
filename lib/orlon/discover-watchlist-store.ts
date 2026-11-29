import { createHash, randomUUID } from "node:crypto"
import { d1Mutate, d1Read } from "@/lib/server/d1"
import { discoverSearchBody, type Filters } from "./discover-filters"
import type { SearchResult } from "./discover"
import {
  applyWatchlistSnapshot,
  readWatchlistSample,
  watchlistKey,
  WATCHLIST_LIMIT,
  type DiscoverWatchlists,
  type StoredWatchlist,
  type WatchlistSnapshot,
} from "./discover-watchlists"
import { webFetch } from "./legacy-web"
import { deviceId, SESSION_COOKIE } from "./session"

const CHECK_INTERVAL = 15 * 60_000
const RETRY_INTERVAL = 5 * 60_000
const PAGE_SIZE = 40

type WatchlistState = {
  items: StoredWatchlist[]
  nextCheckAt: number
  checkUnavailable: boolean
}

const EMPTY: WatchlistState = { items: [], nextCheckAt: 0, checkUnavailable: false }

export function exposeWatchlists(state: WatchlistState): DiscoverWatchlists {
  return {
    items: state.items.map(({ id, filters, unread }) => ({ id, filters, unread })),
    checkUnavailable: state.checkUnavailable,
  }
}

export async function readWatchlists(key: string) {
  return (await d1Read<WatchlistState>(key))?.value ?? EMPTY
}

type DiscoverReader = <T>(path: string, body?: unknown) => Promise<T | null>

export function watchlistReader(request: Request, token: string): DiscoverReader {
  const { device } = deviceId(request)
  return async <T,>(path: string, body?: unknown): Promise<T | null> => {
    try {
      const reply = await webFetch(`/api/discover${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          Accept: "application/json",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          Cookie: `orlon_device=${device}; ${SESSION_COOKIE}=${token}`,
          "X-Orlon-Client": "web",
          "User-Agent": "Orlon-Web",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(7000)]),
      })
      return reply.ok ? (await reply.json()) as T : null
    } catch {
      return null
    }
  }
}

function revisionOf(value: unknown) {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null
}

const fingerprint = (value: string) =>
  createHash("sha256").update(value).digest("hex").slice(0, 24)

export async function watchlistSnapshot(
  read: DiscoverReader,
  filters: Filters
): Promise<WatchlistSnapshot | null> {
  const path = filters.q ? "/understand" : ""
  const latest = { ...filters, sort: "newest" }
  const page = (number: number) => read<SearchResult>(
    path, discoverSearchBody(latest, number, PAGE_SIZE)
  )
  const first = await page(1)
  const revision = revisionOf(first?.updatedAt)
  if (!first || first.warming || !revision || !Array.isArray(first.items)) return null
  if (first.relaxed || first.softened) return { revision, items: [], hasMore: false }

  const items = first.items.slice(0, PAGE_SIZE)
  let hasMore = first.hasMore
  if (hasMore) {
    const second = await page(2)
    if (!second || second.updatedAt !== revision || second.warming ||
      second.relaxed || second.softened || !Array.isArray(second.items)) return null
    items.push(...second.items.slice(0, PAGE_SIZE))
    hasMore = second.hasMore
  }

  return {
    revision,
    items: items.map((item) => readWatchlistSample(item, fingerprint)).filter(
      (item) => item !== null
    ),
    hasMore,
  }
}

export async function saveWatchlist(key: string, filters: Filters, read: DiscoverReader) {
  const identity = watchlistKey(filters)
  const current = await readWatchlists(key)
  if (current.items.some((item) => watchlistKey(item.filters) === identity)) return current
  if (current.items.length >= WATCHLIST_LIMIT) return null

  const item: StoredWatchlist = {
    id: randomUUID(),
    filters,
    unread: [],
    revision: null,
    seen: [],
    oldestPublishedAt: null,
  }
  const snapshot = await watchlistSnapshot(read, filters)
  const saved = snapshot ? applyWatchlistSnapshot(item, snapshot) : item

  return d1Mutate<WatchlistState, WatchlistState | null>(key, EMPTY, (state) => {
    if (state.items.some((item) => watchlistKey(item.filters) === identity))
      return { value: state, result: state }
    if (state.items.length >= WATCHLIST_LIMIT) return { value: state, result: null }
    const value = { ...state, items: [...state.items, saved] }
    return { value, result: value }
  })
}

export async function checkWatchlists(key: string, read: DiscoverReader) {
  const now = Date.now()
  const current = await readWatchlists(key)
  if (!current.items.length || current.nextCheckAt > now) return current

  // Claim the check before making search requests so refreshes in different
  // tabs and Worker isolates share the same interval.
  const nextCheckAt = now + CHECK_INTERVAL
  const claim = await d1Mutate<WatchlistState, StoredWatchlist[] | null>(
    key, EMPTY, (state) => {
      if (!state.items.length || state.nextCheckAt > now)
        return { value: state, result: null }
      return { value: { ...state, nextCheckAt }, result: state.items }
    }
  )
  if (!claim) return readWatchlists(key)

  const source = await read<{ updatedAt?: string }>("/sources")
  const revision = revisionOf(source?.updatedAt)
  const due = revision
    ? claim.filter((item) => !item.revision || Date.parse(item.revision) < Date.parse(revision))
    : []
  const snapshots = await Promise.all(due.map(async (item) => ({
    id: item.id,
    snapshot: await watchlistSnapshot(read, item.filters),
  })))
  const lookup = new Map(snapshots.map(({ id, snapshot }) => [id, snapshot]))
  const unavailable = !revision || snapshots.some(({ snapshot }) =>
    !snapshot || Date.parse(snapshot.revision) < Date.parse(revision!)
  )

  return d1Mutate<WatchlistState, WatchlistState>(key, EMPTY, (state) => {
    if (state.nextCheckAt !== nextCheckAt) return { value: state, result: state }
    const value = {
      items: state.items.map((item) => {
        const snapshot = lookup.get(item.id)
        return snapshot ? applyWatchlistSnapshot(item, snapshot) : item
      }),
      nextCheckAt: unavailable ? Date.now() + RETRY_INTERVAL : nextCheckAt,
      checkUnavailable: unavailable,
    }
    return { value, result: value }
  })
}

export async function updateWatchlist(key: string, id: string, readIds?: string[]) {
  return d1Mutate<WatchlistState, WatchlistState>(key, EMPTY, (state) => {
    const ids = readIds ? new Set(readIds) : null
    const items = ids
      ? state.items.map((item) => item.id === id
          ? { ...item, unread: item.unread.filter((match) => !ids.has(match.id)) }
          : item
        )
      : state.items.filter((item) => item.id !== id)
    const value = { ...state, items }
    return { value, result: value }
  })
}
