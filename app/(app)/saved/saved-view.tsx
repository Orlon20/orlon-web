"use client"

import {
  CardSkeleton,
  OpportunityCard,
} from "@/app/(app)/discover/opportunity-card"
import { OpportunityDetail } from "@/app/(app)/discover/opportunity-detail"
import {
  OrlonAuthDialog,
  type AuthMode,
} from "@/app/components/layout/account/orlon-auth-dialog"
import {
  EMPTY_PRIMARY,
  EMPTY_SECONDARY,
  EmptyState,
} from "@/app/components/layout/empty-state"
import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { EASE_STANDARD } from "@/lib/motion"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import {
  discoverApi,
  DiscoverError,
  type Opportunity,
} from "@/lib/orlon/discover"
import { cn } from "@/lib/utils"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Bookmark, Clock, Compass, X } from "lucide-react"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import Link from "next/link"
import { useMemo, useState } from "react"
import { toast } from "@/components/ui/toast"

type Sort = "recent" | "deadline"

const CHIP =
  "ease-standard inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[0.875rem] transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-ring"

function byDeadline(a: Opportunity, b: Opportunity) {
  const t = (o: Opportunity) =>
    o.deadline ? Date.parse(o.deadline) || Infinity : Infinity
  return t(a) - t(b)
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
                : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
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

  // Removing a card takes it out of the list at once and puts it back if the
  // server refuses, so the grid never waits on a round trip.
  const remove = useMutation({
    mutationFn: (id: string) => discoverApi.unsave(id),
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: ["discover-saved"] })
      const previous = queryClient.getQueryData<{ items: Opportunity[] }>([
        "discover-saved",
      ])
      queryClient.setQueryData<{ items: Opportunity[] }>(
        ["discover-saved"],
        (current) =>
          current
            ? { items: current.items.filter((item) => item.id !== id) }
            : current
      )
      return { previous }
    },
    onError: (error, _id, context) => {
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
  const items = useMemo(() => {
    const list =
      activeCategory === "all"
        ? all
        : all.filter((o) => o.category === activeCategory)
    return sort === "deadline" ? [...list].sort(byDeadline) : list
  }, [all, activeCategory, sort])
  const showSkeleton = useDelayedLoading(
    savedQuery.isLoading && !savedQuery.data,
    250
  )
  // How many of the kept opportunities close within the week. It is the one
  // thing worth surfacing above the grid: a saved item is easy to forget.
  // The clock is read once per visit, so the count is stable while the page
  // is open and the render stays pure.
  const [openedAt] = useState(() => Date.now())
  const closingSoon = useMemo(() => {
    const week = openedAt + 7 * 86400000
    return all.filter((o) => {
      if (!o.deadline) return false
      const at = Date.parse(o.deadline)
      return Number.isFinite(at) && at >= openedAt && at <= week
    }).length
  }, [all, openedAt])

  const authDialog = (
    <OrlonAuthDialog
      open={authMode !== null}
      onOpenChange={(open) => !open && setAuthMode(null)}
      initialMode={authMode ?? "login"}
    />
  )

  // Empty and error states use the list's own container, so the page keeps one
  // width and one set of margins whatever state it is in.
  const centered = (node: React.ReactNode) => (
    <div className="mx-auto flex min-h-full w-full max-w-[1080px] items-center justify-center px-4 py-16 md:px-6">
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

  const error = savedQuery.error
  if (error) {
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

  if (savedQuery.isSuccess && all.length === 0) {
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
        className="bg-background pointer-events-none sticky top-0 z-30 -mx-4 h-[calc(var(--spacing-app-header)+env(safe-area-inset-top)+0.25rem)] mask-b-from-60% md:-mx-6 md:h-8"
      />

      {/* The heading and the count share one baseline, so the eye reads them
          as a pair instead of two blocks at opposite edges. */}
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-[1.375rem] leading-7 font-medium tracking-tight">
          Saved
        </h1>
        {savedQuery.isSuccess && all.length > 0 && (
          <p className="text-muted-foreground shrink-0 text-[0.8125rem] tabular-nums">
            {all.length} {all.length === 1 ? "opportunity" : "opportunities"}
          </p>
        )}
      </div>
      <p className="text-muted-foreground mt-0.5 text-[0.875rem] leading-5">
        {savedQuery.isSuccess && all.length === 0
          ? "Nothing kept yet."
          : "Everything you've kept from Discover, in one place."}
      </p>

      <LayoutGroup>
        {/* One toolbar: categories on the left, how it is ordered and what is
            closing on the right. Nothing floats off on its own. */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-2">
          {present.length > 1 ? (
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
          ) : (
            <span className="flex-1" />
          )}
          <div className="ml-auto flex items-center gap-3">
            {savedQuery.isSuccess && closingSoon > 0 && (
              <span className="text-muted-foreground inline-flex items-center gap-1.5 text-[0.8125rem] whitespace-nowrap">
                <Clock className="size-3.5 shrink-0" strokeWidth={1.8} />
                {closingSoon} closing this week
              </span>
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

        {/* A single saved item is centred at reading width rather than left
            behind in the first third of a three-column grid. */}
        <div
          className={cn(
            "mt-3 grid auto-rows-fr gap-2.5",
            items.length === 1 && !showSkeleton
              ? "mx-auto w-full max-w-md"
              : "@xl/discover:grid-cols-2 @4xl/discover:grid-cols-3"
          )}
        >
          {showSkeleton ? (
            Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)
          ) : (
            <AnimatePresence initial={true} mode="popLayout">
              {items.map((o, i) => (
                <motion.div
                  key={o.id}
                  layout
                  // `pr-6` on the title keeps its first line clear of the
                  // remove button that appears over the card's top-right.
                  className="group/saved relative min-w-0 [&_.line-clamp-2]:pr-6"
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
                  {/* A quiet remove: present on hover and on keyboard focus,
                      always reachable by screen readers. */}
                  <button
                    type="button"
                    onClick={() => remove.mutate(o.id)}
                    aria-label={`Remove ${o.title} from Saved`}
                    className="text-muted-icon hover:bg-accent hover:text-foreground focus-visible:ring-ring ease-standard absolute top-2 right-2 grid size-7 place-items-center rounded-full opacity-0 transition-[opacity,background-color,color] duration-(--duration-hover) outline-none group-focus-within/saved:opacity-100 group-hover/saved:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] [@media(hover:none)]:opacity-100"
                  >
                    <X className="size-3.5" strokeWidth={2} />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>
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
