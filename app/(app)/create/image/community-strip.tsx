"use client"

import { edgeMask, useScrollEdges } from "@/app/hooks/use-scroll-edges"
import { imageApi, imageSrc, type MadeImage } from "@/lib/create-image/api"
import { EASE_STANDARD } from "@/lib/motion"
import {
  displayName,
  galleryApi,
  thumbUrl,
  type GalleryItem,
  type GalleryPage,
  type GallerySort,
} from "@/lib/orlon/gallery"
import { useSaveSnapshot, useSnapshot } from "@/lib/query-snapshot"
import { cn } from "@/lib/utils"
import { useInfiniteQuery, useQuery } from "@tanstack/react-query"
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  Heart,
  ImageIcon,
  Loader2,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"

type Tab = GallerySort | "yours"

const TABS: { id: Tab; label: string }[] = [
  { id: "popular", label: "Popular" },
  { id: "latest", label: "Latest" },
  { id: "yours", label: "Yours" },
]
const PAGE = 12
/** Stagger only the first cards; later ones arrive together. */
const STAGGER_MAX = 6
/**
 * Before "Show more": one full row of three on desktop, two rows of two on
 * phones. Card 3 is the one that differs, so it is hidden by CSS on the
 * other breakpoint. This keeps the first paint right without a JS viewport
 * check, so nothing re-flows after load.
 */
const COLLAPSED = 4
const DESKTOP_ROW = 3

/** Card 3 shows on phones before expanding, and on desktop once expanded. */
const hideAt = (i: number, expandedList: boolean) =>
  i === DESKTOP_ROW ? (expandedList ? "max-md:hidden" : "md:hidden") : undefined

function Card({
  src,
  title,
  index,
  onClick,
  label,
  action,
  meta,
  className,
}: {
  src: string
  title: string
  index: number
  onClick: () => void
  label: string
  action: { text: string; icon: React.ComponentType<{ className?: string }> }
  meta?: React.ReactNode
  className?: string
}) {
  const [loaded, setLoaded] = useState(false)
  const ActionIcon = action.icon
  return (
    <motion.li
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.4,
        ease: EASE_STANDARD,
        delay: Math.min(index, STAGGER_MAX) * 0.03,
      }}
      className={cn("group/card min-w-0", className)}
    >
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className="bg-muted border-border/40 hover:border-border focus-visible:ring-ring ease-standard relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border text-left transition-[border-color,translate,box-shadow] duration-(--duration-hover) outline-none hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-14px_rgb(0_0_0/0.55)] focus-visible:ring-[3px] motion-reduce:hover:translate-y-0"
      >
        {!loaded && (
          <span
            className="bg-muted absolute inset-0 animate-pulse"
            aria-hidden
          />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element -- proxied media */}
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          className={cn(
            "ease-standard size-full object-cover transition-[opacity,scale,filter] duration-500 group-hover/card:scale-[1.03] motion-reduce:group-hover/card:scale-100",
            loaded ? "blur-0 opacity-100" : "opacity-0 blur-md"
          )}
        />
        {/* Hover reveals the action and caption; a short scrim keeps the
            caption legible without dimming the photo. */}
        <span
          aria-hidden
          className="ease-standard pointer-events-none absolute top-2 right-2 inline-flex h-6 items-center gap-1 rounded-full bg-black/45 px-2 text-[11px] font-medium text-white opacity-0 backdrop-blur-sm transition-[opacity,translate] duration-(--duration-select) group-focus-within/card:opacity-100 group-hover/card:opacity-100 motion-reduce:transition-none"
        >
          <ActionIcon className="size-3" />
          {action.text}
        </span>
        <span className="ease-standard pointer-events-none absolute inset-x-0 bottom-0 flex translate-y-1 flex-col gap-0.5 bg-gradient-to-t from-black/60 to-transparent px-3 pt-10 pb-2.5 text-white opacity-0 transition-[opacity,translate] duration-(--duration-select) group-focus-within/card:translate-y-0 group-focus-within/card:opacity-100 group-hover/card:translate-y-0 group-hover/card:opacity-100 motion-reduce:transition-none">
          <span className="line-clamp-2 text-xs leading-4 font-medium [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">
            {title}
          </span>
          {meta}
        </span>
      </button>
    </motion.li>
  )
}

const GRID = "grid grid-cols-2 gap-3 md:grid-cols-3"

function Skeletons() {
  return (
    <ul className={GRID} aria-busy>
      {Array.from({ length: COLLAPSED }, (_, i) => (
        <li
          key={i}
          className={cn(
            "bg-muted aspect-[4/3] animate-pulse rounded-2xl",
            hideAt(i, false)
          )}
        />
      ))}
    </ul>
  )
}

/**
 * Under the Create image prompt: Popular and Latest from the community, and
 * your own images (accounts only). One row sits under the prompt; "Show
 * more" grows the list in place. The page scrolls naturally, so the gallery
 * has no scroller of its own.
 */
export function CommunityStrip({
  onUse,
  onOpenMine,
  scrollParent,
  signedIn,
  variant = "grid",
  className,
}: {
  /** "row": the phone layout, one swipeable row above the composer. */
  variant?: "grid" | "row"
  className?: string
  /** A community image's prompt goes into the composer. */
  onUse: (title: string) => void
  /** One of your images opens in the viewer. */
  onOpenMine: (image: MadeImage) => void
  scrollParent: React.RefObject<HTMLElement | null>
  /** Guests see the community tabs only; "Yours" needs an account. */
  signedIn: boolean
}) {
  const [picked, setPicked] = useState<Tab>("popular")
  const tab: Tab = picked === "yours" && !signedIn ? "popular" : picked
  const tabs = signedIn ? TABS : TABS.filter((t) => t.id !== "yours")
  const [expanded, setExpanded] = useState(false)
  // Overflow stays clipped only while the list animates; afterwards card
  // hovers and shadows are free to draw past the grid.
  const [settled, setSettled] = useState(false)
  const [mineShown, setMineShown] = useState(PAGE)
  const sectionRef = useRef<HTMLElement>(null)
  const sentinel = useRef<HTMLDivElement>(null)

  // Last visit's first page shows at once while the fresh one loads.
  const communitySnapshot = useSnapshot<GalleryPage>(
    `gallery-strip:${tab}`,
    tab !== "yours"
  )
  const community = useInfiniteQuery<GalleryPage>({
    queryKey: ["gallery-strip", tab],
    queryFn: ({ pageParam }) =>
      galleryApi.page(tab as GallerySort, pageParam as string | null),
    initialPageParam: null,
    getNextPageParam: (last) => last.cursor ?? undefined,
    enabled: tab !== "yours",
    staleTime: 5 * 60_000,
    retry: false,
    placeholderData: communitySnapshot
      ? { pages: [communitySnapshot], pageParams: [null] }
      : undefined,
  })
  const mineSnapshot = useSnapshot<Awaited<ReturnType<typeof imageApi.list>>>(
    "image-library",
    tab === "yours"
  )
  const mine = useQuery({
    queryKey: ["image-library", "strip"],
    queryFn: imageApi.list,
    enabled: tab === "yours",
    staleTime: 15_000,
    retry: false,
    placeholderData: mineSnapshot,
  })
  const firstPage = community.data?.pages[0]
  useSaveSnapshot(
    `gallery-strip:${tab}`,
    firstPage,
    tab !== "yours" && community.isSuccess && !community.isPlaceholderData
  )
  useSaveSnapshot(
    "image-library",
    mine.data,
    tab === "yours" && mine.isSuccess && !mine.isPlaceholderData
  )

  const communityItems: GalleryItem[] = (() => {
    const seen = new Set<string>()
    return (community.data?.pages.flatMap((p) => p.items) ?? []).filter((i) =>
      seen.has(i.id) ? false : (seen.add(i.id), true)
    )
  })()
  const mineItems = mine.data?.items ?? []
  const itemCount = tab === "yours" ? mineItems.length : communityItems.length
  const loading = tab === "yours" ? mine.isLoading : community.isLoading
  const closed = community.data?.pages[0]?.closed
  const canExpand =
    tab === "yours"
      ? mineItems.length > DESKTOP_ROW
      : communityItems.length > DESKTOP_ROW || Boolean(community.hasNextPage)
  const canLoadMore =
    tab === "yours"
      ? mineShown < mineItems.length
      : Boolean(community.hasNextPage)

  // Once open, more load as the reader nears the end. Re-observe when the
  // list grows so a sentinel that is still in range keeps loading.
  const { fetchNextPage, isFetchingNextPage } = community
  useEffect(() => {
    if (!expanded || !canLoadMore) return
    const el = sentinel.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        if (tab === "yours") setMineShown((n) => n + PAGE)
        else if (!isFetchingNextPage) void fetchNextPage()
      },
      { root: scrollParent.current, rootMargin: "600px 0px" }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [
    expanded,
    canLoadMore,
    tab,
    itemCount,
    isFetchingNextPage,
    fetchNextPage,
    scrollParent,
  ])

  const fold = () => {
    setSettled(false)
    setExpanded(false)
    setMineShown(PAGE)
  }

  // Glide back to the gallery header first, then fold the list away, so the
  // reader keeps the row they were looking at and the page never jumps.
  const close = () => {
    const parent = scrollParent.current
    const section = sectionRef.current
    if (!parent || !section) return fold()
    const top =
      section.getBoundingClientRect().top -
      parent.getBoundingClientRect().top +
      parent.scrollTop -
      72
    const target = Math.max(0, top)
    if (parent.scrollTop - target < 8) return fold()
    let settle: ReturnType<typeof setTimeout>
    const onScroll = () => {
      clearTimeout(settle)
      settle = setTimeout(() => {
        parent.removeEventListener("scroll", onScroll)
        fold()
      }, 90)
    }
    parent.addEventListener("scroll", onScroll, { passive: true })
    parent.scrollTo({ top: target, behavior: "smooth" })
    onScroll()
  }

  const open = () => {
    setSettled(false)
    setExpanded(true)
  }

  const cards = (
    from: number,
    to: number | undefined,
    expandedList: boolean
  ) =>
    tab === "yours"
      ? mineItems
          .slice(from, to)
          .map((img, k) => (
            <Card
              key={img.id}
              src={imageSrc(img.id)}
              title={img.title}
              index={from + k}
              className={hideAt(from + k, expandedList)}
              label={`Open ${img.title}`}
              action={{ text: "Open", icon: ArrowUpRight }}
              onClick={() => onOpenMine(img)}
            />
          ))
      : communityItems.slice(from, to).map((item, k) => (
          <Card
            key={item.id}
            src={thumbUrl(item.id)}
            title={item.title}
            index={from + k}
            className={hideAt(from + k, expandedList)}
            label={`Use the prompt: ${item.title}`}
            action={{ text: "Use prompt", icon: CornerDownLeft }}
            onClick={() => onUse(item.title)}
            meta={
              <span className="flex items-center justify-between gap-2 text-[11px] text-white/80">
                <span className="truncate">{displayName(item)}</span>
                <span className="flex items-center gap-1 tabular-nums">
                  <Heart className="size-3" strokeWidth={2} />
                  {item.hearts}
                </span>
              </span>
            }
          />
        ))

  const body = loading ? (
    <Skeletons />
  ) : tab === "yours" && mineItems.length === 0 ? (
    <div className="flex flex-col items-center py-10 text-center">
      <ImageIcon className="text-muted-icon mb-2 size-6" strokeWidth={1.5} />
      <p className="text-sm font-medium">No images yet</p>
      <p className="text-muted-foreground mt-0.5 text-sm">
        What you create shows up here.
      </p>
    </div>
  ) : (
    <>
      <ul className={GRID}>{cards(0, COLLAPSED, false)}</ul>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="more"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.4, ease: EASE_STANDARD }}
            onAnimationComplete={() => setSettled(true)}
            className={cn("min-w-0", !settled && "overflow-hidden")}
          >
            <ul className={cn(GRID, "pt-3")}>
              {cards(
                DESKTOP_ROW,
                tab === "yours" ? mineShown : undefined,
                true
              )}
            </ul>
            {isFetchingNextPage && tab !== "yours" && (
              <p className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-xs">
                <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
                Loading more
              </p>
            )}
            <div ref={sentinel} aria-hidden className="h-px" />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )

  if (tab !== "yours" && (community.isError || closed)) return null

  const tabList = (
    <div
      role="tablist"
      aria-label="Show"
      className="bg-muted/60 relative isolate inline-flex shrink-0 rounded-full p-0.5"
    >
      {tabs.map((t) => {
        const selected = tab === t.id
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => {
              setPicked(t.id)
              setMineShown(PAGE)
            }}
            className={cn(
              "focus-visible:ring-ring relative h-7 rounded-full px-3 text-xs transition-colors duration-(--duration-select) outline-none focus-visible:ring-[3px]",
              selected
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {selected && (
              <motion.span
                layoutId={`strip-tab-${variant}`}
                aria-hidden
                className="bg-background dark:bg-selected absolute inset-0 -z-10 rounded-full shadow-[0_1px_2px_rgb(0_0_0/0.08)] dark:shadow-none"
                transition={{ type: "spring", stiffness: 520, damping: 40 }}
              />
            )}
            {t.label}
          </button>
        )
      })}
    </div>
  )

  if (variant === "row") {
    return (
      <RowStrip
        className={className}
        title={tab === "yours" ? "Your images" : "From the community"}
        tabs={tabList}
        loading={loading}
        tab={tab}
        community={communityItems}
        mine={mineItems}
        onUse={onUse}
        onOpenMine={onOpenMine}
      />
    )
  }

  return (
    <section
      ref={sectionRef}
      aria-label="Images"
      className={cn(
        "mx-auto mt-6 flex w-full max-w-[720px] flex-col px-4 pb-6 md:mt-10 md:px-6 md:pb-16 @3xl/main:md:px-0",
        className
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-muted-foreground text-sm">
          {tab === "yours" ? "Your images" : "From the community"}
        </h2>
        {tabList}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          {body}
        </motion.div>
      </AnimatePresence>

      {!loading && (expanded ? itemCount > 0 : canExpand) && (
        <div className="mt-4 flex justify-center">
          <motion.button
            type="button"
            onClick={expanded ? close : open}
            whileTap={{ scale: 0.96 }}
            className="bg-card border-border/60 hover:bg-accent text-muted-foreground hover:text-foreground focus-visible:ring-ring shadow-elevated inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-xs transition-colors outline-none focus-visible:ring-[3px]"
          >
            {expanded ? "Show less" : "Show more"}
            {expanded ? (
              <ChevronUp className="size-3.5" strokeWidth={1.8} />
            ) : (
              <ChevronDown className="size-3.5" strokeWidth={1.8} />
            )}
          </motion.button>
        </div>
      )}
    </section>
  )
}

/**
 * Phones: one swipeable row of portrait cards just above the composer, so
 * the greeting stays put and the composer never moves. Captions are always
 * shown (no hover on touch); the row ends with a "See all" card.
 */
function RowStrip({
  className,
  title,
  tabs,
  loading,
  tab,
  community,
  mine,
  onUse,
  onOpenMine,
}: {
  className?: string
  title: string
  tabs: React.ReactNode
  loading: boolean
  tab: Tab
  community: GalleryItem[]
  mine: MadeImage[]
  onUse: (title: string) => void
  onOpenMine: (image: MadeImage) => void
}) {
  const ref = useRef<HTMLUListElement>(null)
  const items =
    tab === "yours"
      ? mine.slice(0, 12).map((m) => ({
          id: m.id,
          src: imageSrc(m.id),
          title: m.title,
          meta: null as React.ReactNode,
          open: () => onOpenMine(m),
          label: `Open ${m.title}`,
        }))
      : community.slice(0, 12).map((c) => ({
          id: c.id,
          src: thumbUrl(c.id),
          title: c.title,
          meta: (
            <span className="flex items-center gap-1 tabular-nums">
              <Heart className="size-3" strokeWidth={2} />
              {c.hearts}
            </span>
          ) as React.ReactNode,
          open: () => onUse(c.title),
          label: `Use the prompt: ${c.title}`,
        }))
  const edges = useScrollEdges(ref, [tab, items.length])

  return (
    <section
      aria-label="Images"
      className={cn("flex flex-col gap-2.5", className)}
    >
      <div className="flex items-center justify-between gap-3 px-4">
        <h2 className="text-muted-foreground text-[13px]">{title}</h2>
        {tabs}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.ul
          key={tab}
          ref={ref}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-2.5 overflow-x-auto overscroll-x-contain px-4 [&::-webkit-scrollbar]:hidden"
          style={{ maskImage: edgeMask(edges, "1.5rem") }}
        >
          {loading ? (
            Array.from({ length: 3 }, (_, i) => (
              <li
                key={i}
                className="bg-muted aspect-[3/4] w-[38%] shrink-0 animate-pulse rounded-2xl"
              />
            ))
          ) : items.length === 0 ? (
            <li className="text-muted-foreground flex h-24 w-full items-center justify-center rounded-2xl border border-dashed text-sm">
              What you create shows up here.
            </li>
          ) : (
            items.map((it, i) => (
              <motion.li
                key={it.id}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: 0.3,
                  ease: EASE_STANDARD,
                  delay: Math.min(i, 4) * 0.04,
                }}
                className="w-[38%] shrink-0 snap-start"
              >
                <motion.button
                  type="button"
                  onClick={it.open}
                  aria-label={it.label}
                  whileTap={{ scale: 0.97 }}
                  className="bg-muted focus-visible:ring-ring relative block aspect-[3/4] w-full overflow-hidden rounded-2xl text-left outline-none focus-visible:ring-[3px]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- proxied media */}
                  <img
                    src={it.src}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover"
                  />
                  <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-linear-to-t from-black/65 to-transparent px-2.5 pt-8 pb-2 text-white">
                    <span className="line-clamp-2 text-[11px] leading-4 font-medium [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">
                      {it.title}
                    </span>
                    {it.meta && (
                      <span className="text-[10px] text-white/80">
                        {it.meta}
                      </span>
                    )}
                  </span>
                </motion.button>
              </motion.li>
            ))
          )}
          {!loading && tab !== "yours" && items.length > 0 && (
            <li className="w-[30%] shrink-0 snap-start">
              <Link
                href="/create/community"
                className="bg-card border-border/60 text-muted-foreground active:bg-accent flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 rounded-2xl border text-sm"
              >
                <span className="bg-muted text-foreground/80 grid size-9 place-items-center rounded-full">
                  <ArrowUpRight className="size-4" strokeWidth={1.8} />
                </span>
                See all
              </Link>
            </li>
          )}
        </motion.ul>
      </AnimatePresence>
    </section>
  )
}
