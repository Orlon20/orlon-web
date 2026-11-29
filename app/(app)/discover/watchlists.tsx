"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { csrfToken, fetchClient } from "@/lib/fetch"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { discoverApi, type Filters, type Opportunity } from "@/lib/orlon/discover"
import type {
  DiscoverWatchlist,
  DiscoverWatchlists,
  WatchlistMatch,
} from "@/lib/orlon/discover-watchlists"
import { READ_ONLY_STAGING } from "@/lib/orlon/read-only"
import { cn } from "@/lib/utils"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowUpRight, Bell, ChevronDown, Trash2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"

const ENDPOINT = "/api/orlon/discover/watchlists"
const UPDATE_POLL_MS = 5 * 60_000

type WatchlistAction =
  | { action: "save"; filters: Filters }
  | { action: "remove"; id: string }
  | { action: "read"; id: string; matches: string[] }

async function watchlistsRequest(
  update?: WatchlistAction | { action: "check" },
  signal?: AbortSignal
): Promise<DiscoverWatchlists> {
  if (update && !csrfToken()) await fetch("/api/csrf", { signal })
  const response = update
    ? await fetchClient(ENDPOINT, {
        method: "POST",
        body: JSON.stringify(update),
        signal,
      })
    : await fetch(ENDPOINT, { cache: "no-store", signal })
  if (response.ok) return response.json()
  const body = await response.json().catch(() => null)
  throw new Error(typeof body?.error === "string" ? body.error : "Watchlists couldn’t load.")
}

export function useDiscoverWatchlists() {
  const { account } = useOrlonAccount()
  const user = account.state === "signedIn" ? account.user : null
  const queryKey = ["discover-watchlists", user?.username, user?.created]
  const client = useQueryClient()
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => watchlistsRequest(
      READ_ONLY_STAGING ? undefined : { action: "check" },
      signal
    ),
    enabled: Boolean(user),
    refetchInterval: READ_ONLY_STAGING ? false : UPDATE_POLL_MS,
    staleTime: 60_000,
    gcTime: 0,
    retry: false,
  })
  const change = useMutation({
    mutationFn: (update: WatchlistAction) => watchlistsRequest(update),
    onMutate: () => client.cancelQueries({ queryKey, exact: true }),
    onSuccess: (data, update) => {
      client.setQueryData(queryKey, data)
      if (update.action === "save") toast({ title: "Search added to Watchlists." })
    },
    onError: (error) => toast({ title: error.message, status: "error" }),
  })

  return { signedIn: Boolean(user), query, change }
}

const WORK_STYLE: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
}

function watchlistName(filters: Filters, labels: Map<string, string>) {
  return filters.q || labels.get(filters.category) || filters.region ||
    WORK_STYLE[filters.location] || "Opportunities"
}

export function Watchlists({
  open,
  onOpenChange,
  watchlists,
  labels,
  onRun,
  onOpenOpportunity,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  watchlists: ReturnType<typeof useDiscoverWatchlists>
  labels: Map<string, string>
  onRun: (filters: Filters) => void
  onOpenOpportunity: (item: Opportunity) => void
}) {
  const { query, change, signedIn } = watchlists
  const items = query.data?.items ?? []
  const count = items.reduce((total, item) => total + item.unread.length, 0)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [opening, setOpening] = useState<string | null>(null)
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  const changeOpen = (next: boolean) => {
    if (!next) {
      request.current?.abort()
      request.current = null
      setOpening(null)
    }
    onOpenChange(next)
  }

  const openMatch = async (list: DiscoverWatchlist, match: WatchlistMatch) => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setOpening(match.id)
    try {
      const item = await discoverApi.item(match.id, controller.signal)
      if (controller.signal.aborted) return
      changeOpen(false)
      onOpenOpportunity(item)
      if (!READ_ONLY_STAGING)
        change.mutate({ action: "read", id: list.id, matches: [match.id] })
    } catch (error) {
      if (!controller.signal.aborted)
        toast({
          title: error instanceof Error ? error.message : "This opportunity couldn’t load.",
          status: "error",
        })
    } finally {
      if (request.current === controller) {
        request.current = null
        setOpening(null)
      }
    }
  }

  // No account, no watchlists: the bell would open a dialog with nothing in it
  // but a sign-in prompt. A guest simply does not see the control.
  if (!signedIn) return null

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={count > 0 ? `Watchlists, ${count} new` : "Watchlists"}
          className="bg-card border-input relative h-9 shrink-0 gap-1.5 rounded-full px-3 max-sm:w-9 max-sm:px-0"
        >
          <Bell className="text-foreground/85 size-4" strokeWidth={1.8} aria-hidden="true" />
          <span className="hidden sm:inline">Watchlists</span>
          {count > 0 && (
            <span className="bg-selected text-foreground rounded-full px-1.5 text-xs tabular-nums max-sm:absolute max-sm:top-0.5 max-sm:right-0.5 max-sm:px-1 max-sm:text-[9px]" role="status">
              <span aria-hidden="true">{count}</span>
              <span className="sr-only">{count} new {count === 1 ? "match" : "matches"}</span>
            </span>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[min(85dvh,620px)] flex-col gap-4 overflow-hidden">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>Watchlists</DialogTitle>
          <DialogDescription>
            Discover checks saved searches for new matches while you’re here and when you return.
          </DialogDescription>
        </DialogHeader>

        {query.isError && !query.data ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-muted-foreground text-sm" role="alert">{query.error.message}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>Try again</Button>
          </div>
        ) : query.isPending ? (
          <p role="status" className="text-muted-foreground text-sm">Loading saved searches…</p>
        ) : (
          <div className="min-h-0 overflow-y-auto">
            {query.data?.checkUnavailable && (
              <p className="text-muted-foreground mb-3 text-sm" role="status">
                Some searches couldn’t update. Discover will try again shortly.
              </p>
            )}
            {items.length === 0 ? (
              <p className="bg-card text-muted-foreground border-border/60 rounded-xl border p-4 text-sm">
                {READ_ONLY_STAGING ? "No saved searches yet." : "Run a search in Discover, then choose Save search."}
              </p>
            ) : (
              <ul className="bg-card border-border/60 divide-border/60 divide-y rounded-xl border">
                {items.map((list) => {
                  const name = watchlistName(list.filters, labels)
                  const scope = [
                    list.filters.q && labels.get(list.filters.category),
                    WORK_STYLE[list.filters.location],
                    list.filters.region,
                  ].filter(Boolean).join(" · ")
                  const newCount = list.unread.length
                  const showUpdates = expanded === list.id
                  return (
                    <li key={list.id} className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          className="hover:bg-accent focus-visible:ring-ring flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left outline-none transition-colors focus-visible:ring-[3px]"
                          aria-label={`Open saved search ${name}`}
                          onClick={() => { changeOpen(false); onRun(list.filters) }}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{name}</span>
                            {scope && scope !== name && <span className="text-muted-foreground block truncate text-xs">{scope}</span>}
                          </span>
                          <ArrowUpRight className="text-muted-icon size-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                        </button>
                        {!READ_ONLY_STAGING && (
                          <Button
                            type="button" size="icon" variant="ghost"
                            className="text-muted-icon hover:text-destructive size-9 shrink-0"
                            aria-label={`Remove saved search ${name}`}
                            disabled={change.isPending}
                            onClick={() => change.mutate({ action: "remove", id: list.id })}
                          >
                            <Trash2 className="size-4" strokeWidth={1.8} aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                      {newCount > 0 && (
                        <>
                          <Button
                            type="button" size="sm" variant="ghost"
                            aria-expanded={showUpdates}
                            aria-controls={`watchlist-updates-${list.id}`}
                            className="text-foreground h-8 gap-1.5 px-2 text-xs"
                            onClick={() => setExpanded(showUpdates ? null : list.id)}
                          >
                            {newCount} new {newCount === 1 ? "match" : "matches"}
                            <ChevronDown className={cn("text-muted-icon size-3.5 transition-transform motion-reduce:transition-none", showUpdates && "rotate-180")} aria-hidden="true" />
                          </Button>
                          <div id={`watchlist-updates-${list.id}`} hidden={!showUpdates}>
                            <ul className="border-border/70 divide-border/60 divide-y border-t">
                              {list.unread.map((match) => (
                                <li key={match.id}>
                                  <button
                                    type="button"
                                    className="hover:bg-accent focus-visible:ring-ring flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left outline-none transition-colors focus-visible:ring-[3px] disabled:opacity-60"
                                    disabled={opening !== null || change.isPending}
                                    onClick={() => void openMatch(list, match)}
                                  >
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate text-sm">{match.title}</span>
                                      {match.organization && <span className="text-muted-foreground block truncate text-xs">{match.organization}</span>}
                                    </span>
                                    {opening === match.id && <span role="status" className="text-muted-foreground shrink-0 text-xs">Opening…</span>}
                                  </button>
                                </li>
                              ))}
                            </ul>
                            {!READ_ONLY_STAGING && (
                              <Button
                                type="button" variant="ghost" size="sm"
                                disabled={change.isPending}
                                onClick={() => change.mutate({
                                  action: "read", id: list.id, matches: list.unread.map(({ id }) => id),
                                })}
                              >
                                Mark seen
                              </Button>
                            )}
                          </div>
                        </>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
