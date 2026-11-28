"use client"

import { COMPOSER_CONTROL } from "@/app/components/chat-input/control-styles"
import { OrlonAuthDialog } from "@/app/components/layout/account/orlon-auth-dialog"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { edgeMask, useScrollEdges } from "@/app/hooks/use-scroll-edges"
import { ErrorNotice } from "@/components/errors/error-notice"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { normalizeError, type NormalizedError } from "@/lib/errors"
import { EASE_STANDARD } from "@/lib/motion"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import {
  discoverApi,
  DiscoverError,
  EMPTY_FILTERS,
  hasRefinements,
  type Category,
  type Filters,
  type HomeFeed,
  type Opportunity,
  type SearchResult,
} from "@/lib/orlon/discover"
import {
  curateExpandedSections,
  opportunityKey,
  type ExpandedSection,
  type ExpandedSectionKey,
} from "@/lib/orlon/discover-sections"
import { cn } from "@/lib/utils"
import { useInfiniteQuery, useQuery } from "@tanstack/react-query"
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  LocateFixed,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react"
import { motion } from "motion/react"
import { useEffect, useMemo, useRef, useState } from "react"
import { CardSkeleton, OpportunityCard } from "./opportunity-card"
import { OpportunityDetail } from "./opportunity-detail"
import { PersonaliseCard, TuneDiscover } from "./tune-discover"

const ICON = { className: "size-4 shrink-0", strokeWidth: 1.8 } as const

/**
 * The categories Discover publishes. They are shown before the counts arrive
 * so the page has its shape on the first frame; the live list replaces them a
 * moment later, counts and all.
 */
const KNOWN_CATEGORIES: Category[] = [
  { id: "jobs", label: "Jobs", count: 0, note: null },
  { id: "internships", label: "Internships", count: 0, note: null },
  { id: "scholarships", label: "Scholarships", count: 0, note: null },
  { id: "grants", label: "Grants", count: 0, note: null },
  { id: "hackathons", label: "Hackathons", count: 0, note: null },
  { id: "startups", label: "Startups", count: 0, note: null },
  { id: "events", label: "Events", count: 0, note: null },
  { id: "deals", label: "Deals", count: 0, note: null },
]

// Select needs a non-empty value for "any".
const ANY = "any"

const OPTIONS: {
  key: "location" | "experience" | "deadline" | "sort"
  label: string
  values: [string, string][]
}[] = [
  {
    key: "location",
    label: "Work style",
    values: [
      [ANY, "Any"],
      ["remote", "Remote"],
      ["hybrid", "Hybrid"],
      ["onsite", "On-site"],
    ],
  },
  {
    key: "experience",
    label: "Experience",
    values: [
      [ANY, "Any level"],
      ["beginner", "Beginner"],
      ["intermediate", "Intermediate"],
      ["advanced", "Advanced"],
    ],
  },
  {
    key: "deadline",
    label: "Deadline",
    values: [
      [ANY, "Any time"],
      ["week", "This week"],
      ["month", "This month"],
    ],
  },
  {
    key: "sort",
    label: "Sort by",
    values: [
      ["relevance", "Relevance"],
      ["newest", "Newest"],
      ["deadline", "Closing soonest"],
      ["value", "Highest value"],
    ],
  },
]

function FilterFields({
  draft,
  setDraft,
}: {
  draft: Filters
  setDraft: (f: Filters) => void
}) {
  const [locating, setLocating] = useState(false)
  const useApproximate = async () => {
    setLocating(true)
    try {
      const place = await discoverApi.location()
      const value = place.country || place.region || place.city
      if (value) setDraft({ ...draft, region: value })
    } catch {
      // Leave the field for typing; nothing is guessed.
    } finally {
      setLocating(false)
    }
  }

  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
      {OPTIONS.map((o) => (
        <label key={o.key} className="flex min-w-0 flex-col gap-1.5">
          <span className="text-muted-foreground text-xs font-medium">
            {o.label}
          </span>
          <Select
            value={draft[o.key] || ANY}
            onValueChange={(v) =>
              setDraft({ ...draft, [o.key]: v === ANY ? "" : v })
            }
          >
            <SelectTrigger size="sm" className="w-full shadow-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {o.values.map(([value, text]) => (
                <SelectItem key={value} value={value}>
                  {text}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      ))}
      <div className="col-span-2 flex flex-col gap-1.5">
        <label
          htmlFor="discover-region"
          className="text-muted-foreground text-xs font-medium"
        >
          Region
        </label>
        <div className="flex gap-2">
          <Input
            id="discover-region"
            placeholder="Country or city"
            value={draft.region}
            maxLength={60}
            onChange={(e) => setDraft({ ...draft, region: e.target.value })}
            className="h-8 shadow-none"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-8 shrink-0 shadow-none"
            onClick={useApproximate}
            disabled={locating}
            aria-label="Use my approximate location"
            title="Use my approximate location"
          >
            <LocateFixed {...ICON} />
          </Button>
        </div>
      </div>
    </div>
  )
}

/**
 * Which cards widen so a shelf never ends on a half-empty row: at two columns
 * an odd count widens the first card; at three, one or two leading cards take
 * two columns each (dense flow backfills around them). Class names are static
 * so Tailwind can see them.
 */
function featureLayout(n: number, i: number) {
  const two = n % 2 === 1 && i === 0
  const rem = n % 3
  const three = (rem === 2 && i === 0) || (rem === 1 && i < 2)
  return {
    span: cn(
      two && "@xl/discover:col-span-2",
      three ? "@4xl/discover:col-span-2" : two && "@4xl/discover:col-span-1"
    ),
    // Wide cards have room for the listing's own summary.
    summary: cn(
      "hidden",
      two && "@xl/discover:block",
      three ? "@4xl/discover:block" : two && "@4xl/discover:hidden"
    ),
    featured: two || three,
  }
}

function CardGrid({
  items,
  labels,
  onOpen,
  fill = false,
}: {
  items: Opportunity[]
  labels: Map<string, string>
  onOpen: (o: Opportunity) => void
  /** Shelves fill their last row; paged results keep a plain grid. */
  fill?: boolean
}) {
  return (
    <div className="grid grid-flow-row-dense gap-2.5 @xl/discover:grid-cols-2 @4xl/discover:grid-cols-3">
      {items.map((o, i) => {
        const layout = fill ? featureLayout(items.length, i) : null
        return (
          <motion.div
            key={o.id}
            className={cn("min-w-0", layout?.span)}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.32,
              ease: EASE_STANDARD,
              delay: Math.min(i % 20, 10) * 0.035,
            }}
          >
            <OpportunityCard
              item={o}
              categoryLabel={labels.get(o.category)}
              onOpen={onOpen}
              summaryClassName={layout?.featured ? layout.summary : undefined}
            />
          </motion.div>
        )
      })}
    </div>
  )
}

function Section({
  title,
  items,
  labels,
  onOpen,
  onViewAll,
  badge,
  action,
}: {
  title: string
  items: Opportunity[]
  labels: Map<string, string>
  onOpen: (o: Opportunity) => void
  /** Only for shelves that have a matching results view. */
  onViewAll?: () => void
  badge?: React.ReactNode
  action?: React.ReactNode
}) {
  if (!items.length) return null
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex h-9 items-center justify-between gap-3 md:h-7">
        <h2 className="flex items-center gap-2 text-[0.9375rem] font-medium">
          {title}
          {badge}
        </h2>
        {action}
        {onViewAll && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onViewAll}
            aria-label={`View all ${title}`}
            className="text-muted-foreground hover:text-foreground -mr-2 h-9 gap-0.5 px-2 text-[0.8125rem] font-normal md:h-7"
          >
            View all
            <ChevronRight className="size-3.5" strokeWidth={1.8} />
          </Button>
        )}
      </div>
      <CardGrid items={items} labels={labels} onOpen={onOpen} fill />
    </section>
  )
}

/**
 * Trending is ranked by real popularity, which only some sources report.
 * When every item comes from one category, say so instead of implying a mix.
 */
function trendingTitle(items: Opportunity[], labels: Map<string, string>) {
  const only =
    items.length && items.every((o) => o.category === items[0].category)
  const label = only ? labels.get(items[0].category) : null
  return label ? `Trending in ${label}` : "Trending"
}

function Skeletons() {
  return (
    <div
      className="grid gap-2.5 @xl/discover:grid-cols-2 @4xl/discover:grid-cols-3"
      aria-busy="true"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  )
}

function Message({ title, body }: { title: string; body?: string }) {
  return (
    <div className="flex flex-col items-center py-16 text-center">
      <p className="text-sm font-medium">{title}</p>
      {body && (
        <p className="text-muted-foreground mt-1 max-w-sm text-sm">{body}</p>
      )}
    </div>
  )
}

/** The shared bottom action for a paginated results list. */
function LoadMoreButton({
  loading,
  onClick,
  label = "Load more opportunities",
}: {
  loading: boolean
  onClick: () => void
  label?: string
}) {
  return (
    <div className="mt-6 flex justify-center">
      <Button
        variant="outline"
        size="sm"
        className="border-border/60 gap-1.5 shadow-none max-md:h-10 max-md:px-4"
        onClick={onClick}
        disabled={loading}
        aria-busy={loading}
      >
        {loading ? (
          <>
            <Loader2 className="size-3.5 animate-spin" strokeWidth={1.8} />
            Loading…
          </>
        ) : (
          <>
            <ChevronDown className="size-3.5" strokeWidth={1.8} />
            {label}
          </>
        )}
      </Button>
    </div>
  )
}

/** One scrolling row; edges fade only on the side that has more to show. */
function CategoryRow({
  categories,
  active,
  onSelect,
}: {
  categories: Category[]
  active: string
  onSelect: (id: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const edges = useScrollEdges(ref, [categories.length])

  // Keep the selected category fully visible instead of half under a fade.
  useEffect(() => {
    ref.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "smooth",
      })
  }, [active])

  return (
    <div
      ref={ref}
      role="tablist"
      aria-label="Categories"
      className={cn(
        "orlon-no-scrollbar relative isolate -mx-1 flex scroll-px-10 gap-0.5 overflow-x-auto overscroll-x-contain px-1"
      )}
      style={{ maskImage: edgeMask(edges) }}
    >
      {[{ id: "all", label: "All", count: 0, note: null }, ...categories].map(
        (c) => {
          const selected = active === c.id
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onSelect(c.id)}
              className={cn(
                "focus-visible:ring-ring relative flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm whitespace-nowrap transition-colors duration-(--duration-select) outline-none focus-visible:ring-[3px] focus-visible:ring-inset",
                selected
                  ? "text-foreground"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground active:bg-accent/80"
              )}
            >
              {selected && (
                <motion.span
                  layoutId="discover-category"
                  aria-hidden
                  className="bg-selected absolute inset-0 -z-10 rounded-full"
                  transition={{ type: "spring", stiffness: 520, damping: 40 }}
                />
              )}
              {c.label}
              {c.id !== "all" && c.count > 0 && (
                <span className="text-muted-foreground text-xs tabular-nums">
                  {c.count}
                </span>
              )}
            </button>
          )
        }
      )}
    </div>
  )
}

export function DiscoverView({
  initialHome = null,
  initialCategories = null,
}: {
  /** The feed as it was on the server, so the first paint has listings. */
  initialHome?: HomeFeed | null
  initialCategories?: Category[] | null
} = {}) {
  const isMobile = useBreakpoint(768)
  const { account } = useOrlonAccount()
  const signedIn = account.state === "signedIn"
  // Always opens on All; nothing is restored from a previous visit.
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [query, setQuery] = useState("")
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [selected, setSelected] = useState<Opportunity | null>(null)
  const [tuneOpen, setTuneOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [moreSections, setMoreSections] = useState<ExpandedSection[] | null>(
    null
  )
  const [moreLoading, setMoreLoading] = useState(false)
  const [moreError, setMoreError] = useState<NormalizedError | null>(null)
  const moreGuard = useRef(false)
  const moreToken = useRef(0)
  const moreSectionsRef = useRef<HTMLDivElement>(null)

  const categoriesQuery = useQuery({
    queryKey: ["discover-categories"],
    queryFn: discoverApi.categories,
    ...(initialCategories
      ? { initialData: { categories: initialCategories } }
      : {}),
    staleTime: 10 * 60_000,
    retry: false,
  })
  const unavailable =
    categoriesQuery.error instanceof DiscoverError &&
    categoriesQuery.error.code === "discover_unavailable"
  const categories: Category[] = useMemo(
    () => categoriesQuery.data?.categories ?? KNOWN_CATEGORIES,
    [categoriesQuery.data]
  )
  const labels = useMemo(
    () => new Map(categories.map((c) => [c.id, c.label])),
    [categories]
  )

  const browsing =
    filters.category === "all" && !filters.q.trim() && !hasRefinements(filters)

  const homeQuery = useQuery({
    queryKey: ["discover-home"],
    queryFn: discoverApi.home,
    ...(initialHome ? { initialData: initialHome } : {}),
    enabled: browsing && !unavailable,
    staleTime: 5 * 60_000,
    retry: false,
  })

  const results = useInfiniteQuery<SearchResult, DiscoverError>({
    queryKey: ["discover-search", filters],
    queryFn: ({ pageParam }) =>
      discoverApi.search(filters, pageParam as number),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: !browsing && !unavailable,
    staleTime: 60_000,
    retry: false,
  })

  // Home shelves are deduped in display order: a listing belongs to the
  // first shelf it appears on, and the hidden "For you" shelf does not claim
  // cards for a visitor who is not personalised.
  const homeSections = useMemo(() => {
    const data = homeQuery.data
    const used = new Set<string>()
    const usedKeys = new Set<string>()
    const take = (items: Opportunity[]) =>
      items.filter((item) => {
        if (!item?.id) return false
        const key = opportunityKey(item)
        if (used.has(item.id) || usedKeys.has(key)) return false
        used.add(item.id)
        usedKeys.add(key)
        return true
      })

    const personalized = data?.forYou.personalized === true
    const forYou = personalized ? take(data?.forYou.items ?? []) : []
    const trending = take(data?.trending ?? [])
    const closingSoon = take(data?.closingSoon ?? [])
    const newest = take(data?.newest ?? [])
    return {
      personalized,
      forYou,
      trending,
      closingSoon,
      newest,
      items: [...forYou, ...trending, ...closingSoon, ...newest],
      used,
    }
  }, [homeQuery.data])

  const personalized = homeSections.personalized
  const internshipCategoryId =
    categories.find((c) => c.id === "internships")?.id ?? null
  const scholarshipCategoryId =
    categories.find((c) => c.id === "scholarships")?.id ?? null

  // Tuning Discover changes the home shelves. Drop the extra sections so an
  // old profile's recommendations cannot outlive the profile they came from.
  const homeSignature = useMemo(
    () => `${personalized ? 1 : 0}:${[...homeSections.used].sort().join(",")}`,
    [personalized, homeSections.used]
  )
  const lastHomeSignature = useRef<string | null>(null)
  useEffect(() => {
    if (lastHomeSignature.current === null) {
      lastHomeSignature.current = homeSignature
      return
    }
    if (lastHomeSignature.current === homeSignature) return
    lastHomeSignature.current = homeSignature
    moreToken.current += 1
    moreGuard.current = false
    setMoreSections(null)
    setMoreLoading(false)
    setMoreError(null)
  }, [homeSignature])

  useEffect(() => {
    moreToken.current += 1
    moreGuard.current = false
    setMoreSections(null)
    setMoreLoading(false)
    setMoreError(null)
  }, [filters])

  const savedQuery = useQuery({
    queryKey: ["discover-saved"],
    queryFn: discoverApi.saved,
    enabled: signedIn && !unavailable,
    staleTime: 60_000,
    retry: false,
  })
  const savedIds = useMemo(
    () => new Set((savedQuery.data?.items ?? []).map((o) => o.id)),
    [savedQuery.data]
  )

  useEffect(() => {
    if (filtersOpen) setDraft(filters)
  }, [filtersOpen, filters])

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault()
    setFilters((f) => ({ ...f, q: query.slice(0, 200) }))
  }

  const rootRef = useRef<HTMLDivElement>(null)

  // Bring the freshly curated expansion into view; otherwise "Show more"
  // only adds content below the fold and looks like nothing happened.
  useEffect(() => {
    if (!moreSections?.length) return
    const node = moreSectionsRef.current
    if (!node) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    node.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start",
    })
  }, [moreSections])

  // A section's "View all" is the same listings as a full, sorted search.
  // Whatever filters are active stay in place unless the action changes one.
  const viewAll = (patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }))
    rootRef.current?.scrollIntoView({ block: "start" })
  }

  const loadMoreHome = async () => {
    if (moreGuard.current || moreSections !== null) return
    moreGuard.current = true
    setMoreLoading(true)
    setMoreError(null)
    const token = moreToken.current
    const pageSize = 24
    const search = (next: Filters, page = 1) =>
      discoverApi.search(next, page, pageSize).then((r) => r.items)
    try {
      // Sections are fetched together but curated as one set: the worker
      // ranks each query, then the client removes anything already on the
      // home shelves or picked by an earlier section.
      const [
        recommended,
        recent,
        remote,
        internships,
        scholarships,
        deadlines,
      ] = await Promise.all([
        personalized ? search(filters) : Promise.resolve(null),
        search({ ...filters, sort: "newest" }),
        !filters.location || filters.location === "remote"
          ? search({ ...filters, location: "remote" })
          : Promise.resolve(null),
        internshipCategoryId
          ? search({
              ...filters,
              category: internshipCategoryId,
              sort: "relevance",
            })
          : Promise.resolve(null),
        scholarshipCategoryId
          ? search({
              ...filters,
              category: scholarshipCategoryId,
              sort: "relevance",
            })
          : Promise.resolve(null),
        search({ ...filters, sort: "deadline" }),
      ])
      if (token !== moreToken.current) return
      setMoreSections(
        curateExpandedSections({
          home: homeSections.items,
          sources: {
            recommended: personalized ? recommended : null,
            recent,
            remote,
            internships,
            scholarships,
            deadlines,
          },
          categoryIds: {
            internships: internshipCategoryId,
            scholarships: scholarshipCategoryId,
          },
        })
      )
    } catch (error) {
      if (token === moreToken.current) {
        setMoreError(
          normalizeError({
            surface: "discover",
            requestId: "discover-more",
            code: error instanceof DiscoverError ? error.code : "",
            status: error instanceof DiscoverError ? error.status : 0,
            raw: error instanceof Error ? error.message : "",
          })
        )
      }
    } finally {
      if (token === moreToken.current) {
        moreGuard.current = false
        setMoreLoading(false)
      }
    }
  }

  // The pills and the page's shape are already here, so placeholders only
  // need to cover a genuinely slow answer. They are quiet enough that a
  // quarter of a second is not a flash.
  const showHomeSkeleton = useDelayedLoading(
    homeQuery.isLoading && !homeQuery.data,
    250
  )
  const showResultsSkeleton = useDelayedLoading(
    results.isLoading && !results.data,
    250
  )

  const homeMoreAvailable =
    browsing &&
    moreSections === null &&
    Boolean(
      homeQuery.data && !homeQuery.data.warming && homeQuery.data.total > 0
    )

  const refinements =
    [
      filters.location,
      filters.experience,
      filters.deadline,
      filters.region,
    ].filter(Boolean).length + (filters.sort !== "relevance" ? 1 : 0)

  const apply = () => {
    setFilters({ ...draft, q: filters.q, category: filters.category })
    setFiltersOpen(false)
  }
  const reset = () =>
    setDraft({ ...EMPTY_FILTERS, q: filters.q, category: filters.category })

  const footer = (
    <div className="flex items-center justify-between gap-2">
      <Button variant="ghost" size="sm" onClick={reset}>
        Reset
      </Button>
      <Button size="sm" onClick={apply}>
        Show results
      </Button>
    </div>
  )

  const filterButton = (
    <Button
      type="button"
      variant="outline"
      disabled={unavailable}
      className={cn(
        COMPOSER_CONTROL,
        "h-10 shrink-0 gap-1.5 px-3.5 max-sm:w-10 max-sm:px-0"
      )}
      aria-label={refinements ? `Filters, ${refinements} active` : "Filters"}
      onClick={isMobile ? () => setFiltersOpen(true) : undefined}
    >
      <SlidersHorizontal {...ICON} />
      <span className="hidden sm:inline">Filters</span>
      {refinements > 0 && (
        <span className="bg-selected text-foreground grid size-5 place-items-center rounded-full text-xs tabular-nums">
          {refinements}
        </span>
      )}
    </Button>
  )

  const items = results.data?.pages.flatMap((p) => p.items) ?? []
  const first = results.data?.pages[0]

  const tuneAction = (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setTuneOpen(true)}
      className="text-muted-foreground hover:text-foreground -mr-2 h-9 gap-1 rounded-full px-2.5 text-[0.8125rem] font-normal md:h-7"
    >
      <SlidersHorizontal className="size-3.5" strokeWidth={1.8} />
      Tune
    </Button>
  )

  const expandedMeta: Record<
    ExpandedSectionKey,
    {
      title: string
      badge?: React.ReactNode
      action?: React.ReactNode
      onViewAll?: () => void
    }
  > = {
    recommended: {
      title: "Recommended for you",
      badge: (
        <span className="bg-selected text-foreground/85 inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium">
          Personalised
        </span>
      ),
      action: tuneAction,
    },
    recent: {
      title: "Recently added",
      onViewAll: () => viewAll({ sort: "newest" }),
    },
    remote: {
      title: "Remote opportunities",
      onViewAll: () => viewAll({ location: "remote", sort: "relevance" }),
    },
    internships: {
      title: "Internships",
      onViewAll: internshipCategoryId
        ? () => viewAll({ category: internshipCategoryId, sort: "relevance" })
        : undefined,
    },
    scholarships: {
      title: "Scholarships",
      onViewAll: scholarshipCategoryId
        ? () => viewAll({ category: scholarshipCategoryId, sort: "relevance" })
        : undefined,
    },
    deadlines: {
      title: "Upcoming deadlines",
      onViewAll: () => viewAll({ sort: "deadline" }),
    },
  }

  return (
    <div
      ref={rootRef}
      className="@container/discover mx-auto w-full max-w-[1080px] px-4 pb-6 md:px-6"
    >
      {/* Backs the floating header so scrolled cards fade out beneath it,
          like the conversation view. */}
      <div
        aria-hidden
        className="bg-background pointer-events-none sticky top-0 z-30 -mx-4 h-[calc(var(--spacing-app-header)+env(safe-area-inset-top)+0.25rem)] mask-b-from-60% md:-mx-6 md:h-8"
      />

      <h1 className="text-[1.375rem] leading-7 font-medium tracking-tight">
        Discover
      </h1>
      <p className="text-muted-foreground text-[0.875rem] leading-5">
        Real jobs, internships, grants, hackathons and events from public
        sources.
      </p>

      <form onSubmit={submitSearch} className="mt-4 flex gap-2" role="search">
        {/* Same surface, border and focus treatment as the chat composer. */}
        <div className="bg-card border-input focus-within:border-ring/60 ease-standard relative flex h-10 min-w-0 flex-1 items-center rounded-full border shadow-xs transition-[border-color] duration-(--duration-select)">
          <Search
            className="text-muted-icon pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            strokeWidth={1.8}
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search opportunities"
            aria-label="Search opportunities"
            enterKeyHint="search"
            disabled={unavailable}
            className="h-full rounded-full border-0 bg-transparent pr-10 pl-10 shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("")
                setFilters((f) => ({ ...f, q: "" }))
              }}
              className="text-muted-icon hover:text-foreground hover:bg-accent absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full transition-colors"
            >
              <X className="size-3.5" strokeWidth={1.8} />
            </button>
          )}
        </div>
        {isMobile ? (
          <>
            {filterButton}
            <Drawer open={filtersOpen} onOpenChange={setFiltersOpen}>
              <DrawerContent className="max-h-[85dvh]">
                <DrawerTitle className="px-4 pt-3 text-sm font-medium">
                  Filters
                </DrawerTitle>
                <DrawerDescription className="sr-only">
                  Refine opportunities
                </DrawerDescription>
                <div className="overflow-y-auto px-4 pt-3 pb-4">
                  <FilterFields draft={draft} setDraft={setDraft} />
                </div>
                <div className="border-border/60 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                  {footer}
                </div>
              </DrawerContent>
            </Drawer>
          </>
        ) : (
          <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
            <PopoverTrigger asChild>{filterButton}</PopoverTrigger>
            <PopoverContent
              align="end"
              sideOffset={6}
              collisionPadding={12}
              className="flex max-h-[min(var(--radix-popover-content-available-height),480px)] w-[340px] flex-col p-0"
            >
              <p className="px-4 pt-3 text-sm font-medium">Filters</p>
              <div className="min-h-0 overflow-y-auto px-4 pt-3 pb-4">
                <FilterFields draft={draft} setDraft={setDraft} />
              </div>
              <div className="border-border/60 border-t px-3 py-2.5">
                {footer}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </form>

      <div className="mt-3 overflow-x-hidden">
        <CategoryRow
          categories={categories}
          active={filters.category}
          onSelect={(id) => setFilters((f) => ({ ...f, category: id }))}
        />
      </div>

      <div className="mt-4" aria-live="polite">
        {unavailable ? (
          <Message
            title="Discover isn't available yet"
            body="Orlon's Discover service hasn't been switched on for this site. Nothing here is simulated, so this page stays empty until it is."
          />
        ) : categoriesQuery.isError ? (
          <ErrorNotice
            error={normalizeError({
              surface: "discover",
              requestId: "discover-categories",
              code:
                categoriesQuery.error instanceof DiscoverError
                  ? categoriesQuery.error.code
                  : "",
              status:
                categoriesQuery.error instanceof DiscoverError
                  ? categoriesQuery.error.status
                  : 0,
              raw: categoriesQuery.error.message,
            })}
            onRetry={() => void categoriesQuery.refetch()}
            retrying={categoriesQuery.isFetching}
          />
        ) : browsing ? (
          homeQuery.isLoading && !homeQuery.data ? (
            showHomeSkeleton ? (
              <Skeletons />
            ) : (
              <div className="min-h-[240px]" aria-busy="true" />
            )
          ) : homeQuery.isError ? (
            <ErrorNotice
              error={normalizeError({
                surface: "discover",
                requestId: "discover-home",
                code:
                  homeQuery.error instanceof DiscoverError
                    ? homeQuery.error.code
                    : "",
                status:
                  homeQuery.error instanceof DiscoverError
                    ? homeQuery.error.status
                    : 0,
                raw: (homeQuery.error as Error).message,
              })}
              onRetry={() => void homeQuery.refetch()}
              retrying={homeQuery.isFetching}
            />
          ) : homeQuery.data?.warming ? (
            <Message
              title="Gathering opportunities"
              body={homeQuery.data.message}
            />
          ) : (
            <>
              <div className="flex flex-col gap-7">
                {personalized ? (
                  <Section
                    title="For you"
                    items={homeSections.forYou}
                    labels={labels}
                    onOpen={setSelected}
                    badge={
                      <span className="bg-selected text-foreground/85 inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium">
                        Personalised
                      </span>
                    }
                    action={tuneAction}
                  />
                ) : (
                  <PersonaliseCard
                    signedIn={signedIn}
                    onTune={() => setTuneOpen(true)}
                    onSignIn={() => setAuthOpen(true)}
                  />
                )}
                <Section
                  title={trendingTitle(homeSections.trending, labels)}
                  items={homeSections.trending}
                  labels={labels}
                  onOpen={setSelected}
                />
                <Section
                  title="Closing soon"
                  items={homeSections.closingSoon}
                  labels={labels}
                  onOpen={setSelected}
                  onViewAll={() => viewAll({ sort: "deadline" })}
                />
                <Section
                  title="New"
                  items={homeSections.newest}
                  labels={labels}
                  onOpen={setSelected}
                  onViewAll={() => viewAll({ sort: "newest" })}
                />
              </div>
              {moreSections && moreSections.length > 0 && (
                <motion.div
                  ref={moreSectionsRef}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, ease: EASE_STANDARD }}
                  className="border-border/60 mt-9 scroll-mt-[calc(var(--spacing-app-header)+env(safe-area-inset-top)+0.75rem)] border-t pt-7"
                >
                  <div className="flex flex-col gap-7">
                    {moreSections.map((section) => {
                      const meta = expandedMeta[section.key]
                      return (
                        <Section
                          key={section.key}
                          title={meta.title}
                          badge={meta.badge}
                          action={meta.action}
                          items={section.items}
                          labels={labels}
                          onOpen={setSelected}
                          onViewAll={meta.onViewAll}
                        />
                      )
                    })}
                  </div>
                </motion.div>
              )}
              {moreSections && moreSections.length === 0 && !moreError && (
                <div className="border-border/60 mt-9 border-t pt-8">
                  <p className="text-muted-foreground text-center text-sm">
                    Nothing new matches right now. Try tuning Discover or a
                    different filter.
                  </p>
                </div>
              )}
              {moreError && (
                <div className="my-6">
                  <ErrorNotice
                    error={moreError}
                    onRetry={() => void loadMoreHome()}
                    retrying={moreLoading}
                  />
                </div>
              )}
              {!moreError && homeMoreAvailable && (
                <LoadMoreButton
                  loading={moreLoading}
                  label="Show more opportunities"
                  onClick={() => void loadMoreHome()}
                />
              )}
            </>
          )
        ) : results.isLoading && !results.data ? (
          showResultsSkeleton ? (
            <Skeletons />
          ) : (
            <div className="min-h-[240px]" aria-busy="true" />
          )
        ) : results.isError ? (
          <ErrorNotice
            error={normalizeError({
              surface: "discover",
              requestId: `discover-search-${filters.category}-${filters.q}-${filters.sort}-${filters.location}-${filters.experience}-${filters.deadline}-${filters.region}`,
              code: results.error.code ?? "",
              status: results.error.status,
              raw: results.error.message,
            })}
            onRetry={() => void results.refetch()}
            retrying={results.isFetching}
          />
        ) : (
          <>
            <div className="flex flex-col gap-3">
              {Boolean(
                first?.readAs ||
                  (first?.softened && first.unmet?.length) ||
                  first?.uncovered?.length
              ) && (
                <div className="text-muted-foreground flex flex-col gap-1 text-[0.875rem]">
                  {first?.readAs && <p>Showing results for: {first.readAs}</p>}
                  {first?.softened && first.unmet?.length ? (
                    <p>
                      Nothing matched exactly, so these are the closest listings
                      (not {first.unmet.join(", ")}).
                    </p>
                  ) : null}
                  {first?.uncovered?.map((u) => (
                    <p key={u.category}>{u.note}</p>
                  ))}
                </div>
              )}
              {items.length === 0 ? (
                <Message
                  title="No opportunities match"
                  body="Try fewer filters or different words."
                />
              ) : (
                <>
                  <p className="text-muted-foreground text-[0.875rem] tabular-nums">
                    {first?.total ?? items.length}{" "}
                    {(first?.total ?? items.length) === 1
                      ? "result"
                      : "results"}
                  </p>
                  <CardGrid
                    items={items}
                    labels={labels}
                    onOpen={setSelected}
                    // Once every page is in, the list ends on a full row too.
                    fill={!results.hasNextPage}
                  />
                </>
              )}
            </div>
            {results.hasNextPage && (
              <LoadMoreButton
                loading={results.isFetchingNextPage}
                onClick={() => void results.fetchNextPage()}
              />
            )}
          </>
        )}
      </div>

      <OpportunityDetail
        item={selected}
        onOpenChange={(open) => !open && setSelected(null)}
        savedIds={savedIds}
        categoryLabel={selected ? labels.get(selected.category) : undefined}
      />
      <TuneDiscover
        open={tuneOpen}
        onOpenChange={setTuneOpen}
        categories={categories}
      />
      <OrlonAuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        initialMode="login"
      />
    </div>
  )
}
