"use client"

import { OpportunityCard } from "@/app/(app)/discover/opportunity-card"
import { OpportunityDetail } from "@/app/(app)/discover/opportunity-detail"
import {
  OrlonAuthDialog,
  type AuthMode,
} from "@/app/components/layout/account/orlon-auth-dialog"
import {
  EMPTY_PAGE,
  EMPTY_PRIMARY,
  EMPTY_SECONDARY,
  EmptyState,
} from "@/app/components/layout/empty-state"
import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { toast } from "@/components/ui/toast"
import { EASE_STANDARD } from "@/lib/motion"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import {
  discoverApi,
  DiscoverError,
  type Opportunity,
} from "@/lib/orlon/discover"
import { cn } from "@/lib/utils"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Bookmark, Clock, Compass, Loader2, Search, X } from "lucide-react"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import Link from "next/link"
import { useMemo, useState } from "react"

type Sort = "recent" | "deadline"

const CHIP =
  "ease-standard inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[0.875rem] transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-ring"

/** Sort upcoming deadlines soonest-first, undated items next, expired last. */
function byDeadline(a: Opportunity, b: Opportunity, now: number) {
  const rank = (o: Opportunity) => {
    if (!o.deadline) return [1, Infinity] as const
    const at = Date.parse(o.deadline)
    if (!Number.isFinite(at)) return [1, Infinity] as const
    return at >= now ? ([0, at] as const) : ([2, at] as const)
  }
  const [ra, ta] = rank(a)
  const [rb, tb] = rank(b)
  return ra !== rb ? ra - rb : ta - tb
}

function matchesSearch(o: Opportunity, q: string) {
  const haystack = [
    o.title,
    o.organization,
    o.location ?? "",
    ...(o.tags ?? []),
  ]
    .join(" ")
    .toLowerCase()
  return haystack.includes(q)
}

/** A row of pills with a pill that slides to the selected one. */
function Pills<T extends string>({
  id,
  value,
  options,
  onChange,
  label,
}: {
  id: string
  value: T
  options: { value: T; label: string; count?: number }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="orlon-no-scrollbar flex min-w-0 gap-1 overflow-x-auto"
    >
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              CHIP,
              "relative",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-accent"
            )}
          >
            {active && (
              <motion.span
                layoutId={`pill-${id}`}
                className="bg-selected absolute inset-0 rounded-full"
                transition={{ type: "spring", bounce: 0.18, duration: 0.4 }}
              />
            )}
            <span className="relative">{o.label}</span>
            {o.count !== undefined && (
              <span className="text-muted-foreground relative text-[0.8125rem] tabular-nums">
                {o.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function SavedView() {
  const { account } = useOrlonAccount()
  const signedIn = account.state === "signedIn"
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const [selected, setSelected] = useState<Opportunity | null>(null)
  const [category, setCategory] = useState("all")
  const [sort, setSort] = useState<Sort>("recent")
  const [query, setQuery] = useState("")
  const queryClient = useQueryClient()

  const savedQuery = useQuery({
    queryKey: ["discover-saved"],
    queryFn: discoverApi.saved,
    enabled: signedIn,
    staleTime: 60_000,
    gcTime: 30 * 60_000,
    retry: false,
  })
  const categoriesQuery = useQuery({
    queryKey: ["discover-categories"],
    queryFn: discoverApi.categories,
    enabled: signedIn,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: false,
  })
  const labels = useMemo(
    () =>
      new Map(
        (categoriesQuery.data?.categories ?? []).map((c) => [c.id, c.label])
      ),
    [categoriesQuery.data]
  )

  const all = useMemo(() => savedQuery.data?.items ?? [], [savedQuery.data])
  const savedIds = useMemo(() => new Set(all.map((o) => o.id)), [all])

  const restore = useMutation({
    mutationFn: (item: Opportunity) => discoverApi.save(item.id),
    onMutate: async (item: Opportunity) => {
      await queryClient.cancelQueries({ queryKey: ["discover-saved"] })
      queryClient.setQueryData<{ items: Opportunity[] }>(
        ["discover-saved"],
        (current) => {
          if (!current) return { items: [item] }
          if (current.items.some((x) => x.id === item.id)) return current
          return { items: [item, ...current.items] }
        }
      )
    },
    onError: (error) => {
      toast({
        title: error instanceof Error ? error.message : "Couldn't restore that.",
        status: "error",
      })
    },
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: ["discover-saved"] }),
  })

  // Removing a card takes it out of the list at once and offers a quick Undo
  // in case it was clicked by mistake.
  const remove = useMutation({
    mutationFn: (item: Opportunity) => discoverApi.unsave(item.id),
    onMutate: async (item: Opportunity) => {
      await queryClient.cancelQueries({ queryKey: ["discover-saved"] })
      const previous = queryClient.getQueryData<{ items: Opportunity[] }>([
        "discover-saved",
      ])
      queryClient.setQueryData<{ items: Opportunity[] }>(
        ["discover-saved"],
        (current) =>
          current
            ? { items: current.items.filter((x) => x.id !== item.id) }
            : current
      )
      return { previous }
    },
    onSuccess: (_data, item) => {
      toast({
        title: "Removed from Saved",
        description: item.title,
        button: {
          label: "Undo",
          onClick: () => restore.mutate(item),
        },
      })
    },
    onError: (error, _item, context) => {
      if (context?.previous)
        queryClient.setQueryData(["discover-saved"], context.previous)
      toast({
        title: error instanceof Error ? error.message : "Couldn't remove that.",
        status: "error",
      })
    },
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: ["discover-saved"] }),
  })

  const present = useMemo(() => {
    const counts = new Map<string, number>()
    for (const o of all)
      counts.set(o.category, (counts.get(o.category) ?? 0) + 1)
    return [...counts.entries()]
  }, [all])

  // A filter whose last item was unsaved falls back to everything.
  const activeCategory = present.some(([c]) => c === category)
    ? category
    : "all"

  const [openedAt] = useState(() => Date.now())
  const normalizedQuery = query.trim().toLowerCase()

  const items = useMemo(() => {
    let list =
      activeCategory === "all"
        ? all
        : all.filter((o) => o.category === activeCategory)
    if (normalizedQuery) {
      list = list.filter((o) => matchesSearch(o, normalizedQuery))
    }
    return sort === "deadline"
      ? [...list].sort((a, b) => byDeadline(a, b, openedAt))
      : list
  }, [all, activeCategory, normalizedQuery, sort, openedAt])

  const showLoading = useDelayedLoading(
    savedQuery.isLoading && !savedQuery.data,
    250
  )

  const closingSoon = useMemo(() => {
    const week = openedAt + 7 * 86400000
    return all.filter((o) => {
      if (!o.deadline) return false
      const at = Date.parse(o.deadline)
      return Number.isFinite(at) && at >= openedAt && at <= week
    }).length
  }, [all, openedAt])

  const hasActiveFilter = activeCategory !== "all" || normalizedQuery.length > 0

  const authDialog = (
    <OrlonAuthDialog
      open={authMode !== null}
      onOpenChange={(open) => !open && setAuthMode(null)}
      initialMode={authMode ?? "login"}
    />
  )

  const centered = (node: React.ReactNode) => (
    <div className={EMPTY_PAGE}>
      {node}
    </div>
  )

  if (account.state === "unsure" || account.state === "pending")
    return centered(null)

  if (!signedIn) {
    return (
      <>
        {centered(
          <EmptyState
            icon={<Bookmark strokeWidth={1.8} data-icon-motion="bookmark" />}
            title="Saved"
            description="Sign in to keep jobs, grants, hackathons and events you find in Discover, all in one place."
          >
            <button
              type="button"
              className={EMPTY_PRIMARY}
              onClick={() => setAuthMode("login")}
            >
              Sign in
            </button>
            <Link href="/discover" className={EMPTY_SECONDARY}>
              <Compass className="size-4" strokeWidth={1.8} />
              Browse Discover
            </Link>
          </EmptyState>
        )}
        {authDialog}
      </>
    )
  }

  if (savedQuery.isPending) {
    return centered(showLoading ? (
      <p role="status" className="text-muted-foreground flex items-center gap-2 text-sm">
        <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
        Loading saved items…
      </p>
    ) : null)
  }

  const error = savedQuery.error
  if (error && !savedQuery.data) {
    return centered(
      <EmptyState
        icon={<Bookmark strokeWidth={1.8} />}
        title="Saved couldn't load"
        description={
          error instanceof DiscoverError
            ? error.message
            : "Something went wrong. Try again in a moment."
        }
      >
        <button
          type="button"
          className={EMPTY_SECONDARY}
          onClick={() => savedQuery.refetch()}
        >
          Try again
        </button>
      </EmptyState>
    )
  }

  if (all.length === 0) {
    return centered(
      <EmptyState
        icon={<Bookmark strokeWidth={1.8} data-icon-motion="bookmark" />}
        title="Nothing saved yet"
        description="Open anything in Discover and tap Save. It'll wait for you here, with its deadline close at hand."
      >
        <Link href="/discover" className={EMPTY_PRIMARY}>
          <Compass className="size-4" strokeWidth={1.8} />
          Browse Discover
        </Link>
      </EmptyState>
    )
  }

  return (
    <div className="@container/discover mx-auto w-full max-w-[1080px] px-4 pb-16 md:px-6">
      <div
        aria-hidden
        className="bg-background pointer-events-none sticky top-0 z-(--z-raised) -mx-4 h-[calc(var(--spacing-app-header)+env(safe-area-inset-top)+0.25rem)] mask-b-from-60% md:-mx-6 md:h-8"
      />

      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-[1.375rem] leading-7 font-medium tracking-tight">
            Saved
          </h1>
          <span className="text-muted-foreground text-[0.8125rem] tabular-nums">
            {hasActiveFilter
              ? `${items.length} of ${all.length}`
              : `${all.length} ${all.length === 1 ? "opportunity" : "opportunities"}`}
          </span>
        </div>
        <Link
          href="/discover"
          className="text-muted-foreground hover:text-foreground ease-standard inline-flex items-center gap-1.5 text-[0.8125rem] font-medium transition-colors"
        >
          <Compass className="size-3.5" strokeWidth={1.8} />
          Browse Discover
        </Link>
      </div>
      <p className="text-muted-foreground mt-0.5 text-[0.875rem] leading-5">
        Everything you&apos;ve kept from Discover, in one place.
      </p>

      <LayoutGroup>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2.5">
          {present.length > 1 && (
            <Pills
              id="saved-category"
              label="Category"
              value={activeCategory}
              onChange={setCategory}
              options={[
                { value: "all", label: "All", count: all.length },
                ...present.map(([id, count]) => ({
                  value: id,
                  label: labels.get(id) ?? id,
                  count,
                })),
              ]}
            />
          )}

          <div className="ml-auto flex flex-wrap items-center gap-2.5 max-sm:w-full max-sm:justify-between">
            {all.length >= 3 && (
              <div className="border-border/70 bg-muted/40 focus-within:border-ring/60 relative flex h-8 w-44 items-center rounded-full border px-2.5 transition-colors max-sm:flex-1">
                <Search
                  className="text-muted-foreground mr-1.5 size-3.5 shrink-0"
                  strokeWidth={1.8}
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter saved…"
                  aria-label="Filter saved opportunities"
                  className="text-foreground placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-[0.8125rem] outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear filter"
                    className="text-muted-foreground hover:text-foreground ml-1 inline-flex size-4 shrink-0 items-center justify-center rounded-full"
                  >
                    <X className="size-3" strokeWidth={2} />
                  </button>
                )}
              </div>
            )}

            {closingSoon > 0 && (
              <button
                type="button"
                onClick={() => setSort("deadline")}
                className={cn(
                  "ease-standard inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[0.8125rem] whitespace-nowrap transition-colors outline-none",
                  sort === "deadline"
                    ? "text-foreground bg-accent/60"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/40"
                )}
              >
                <Clock className="size-3.5 shrink-0" strokeWidth={1.8} />
                {closingSoon} closing this week
              </button>
            )}

            <Pills<Sort>
              id="saved-sort"
              label="Sort"
              value={sort}
              onChange={setSort}
              options={[
                { value: "recent", label: "Recent" },
                { value: "deadline", label: "Deadline" },
              ]}
            />
          </div>
        </div>

        {items.length === 0 ? (
          <div className="border-border/60 mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center">
            <p className="text-foreground text-sm font-medium">
              No saved opportunities match
            </p>
            <p className="text-muted-foreground mt-1 text-[0.8125rem]">
              Try clearing your filter or switching categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory("all")
                setQuery("")
              }}
              className="bg-accent text-foreground hover:bg-accent/80 mt-3.5 inline-flex h-8 items-center rounded-full px-3.5 text-xs font-medium transition-colors"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div
            className={cn(
              "mt-3.5 grid auto-rows-fr gap-2.5",
              items.length === 1
                ? "mx-auto w-full max-w-md"
                : "@xl/discover:grid-cols-2 @4xl/discover:grid-cols-3"
            )}
          >
            <AnimatePresence initial={true} mode="popLayout">
                {items.map((o, i) => (
                  <motion.div
                    key={o.id}
                    layout
                    className="group/saved relative min-w-0 [&_.line-clamp-2]:pr-7"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{
                      duration: 0.32,
                      ease: EASE_STANDARD,
                      delay: Math.min(i, 10) * 0.03,
                      layout: { duration: 0.3, ease: EASE_STANDARD },
                    }}
                  >
                    <OpportunityCard
                      item={o}
                      categoryLabel={labels.get(o.category)}
                      onOpen={setSelected}
                    />
                    <button
                      type="button"
                      onClick={() => remove.mutate(o)}
                      aria-label={`Remove ${o.title} from Saved`}
                      className="text-muted-icon border-border/50 bg-background/85 hover:bg-accent hover:text-foreground focus-visible:ring-ring ease-standard absolute top-2.5 right-2.5 grid size-7 place-items-center rounded-full border opacity-0 backdrop-blur-xs transition-[opacity,background-color,color] duration-(--duration-hover) outline-none group-focus-within/saved:opacity-100 group-hover/saved:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] [@media(hover:none)]:opacity-100"
                    >
                      <X className="size-3.5" strokeWidth={2} />
                    </button>
                  </motion.div>
                ))}
            </AnimatePresence>
          </div>
        )}
      </LayoutGroup>

      <OpportunityDetail
        item={selected}
        onOpenChange={(open) => !open && setSelected(null)}
        savedIds={savedIds}
        categoryLabel={selected ? labels.get(selected.category) : undefined}
      />
    </div>
  )
}
