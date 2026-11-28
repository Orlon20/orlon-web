"use client"

import { OpportunityCard } from "@/app/(app)/discover/opportunity-card"
import { OpportunityDetail } from "@/app/(app)/discover/opportunity-detail"
import { CompassIcon } from "@/app/components/layout/sidebar/nav-icons"
import { EASE_STANDARD } from "@/lib/motion"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { discoverApi, type Opportunity } from "@/lib/orlon/discover"
import { cn } from "@/lib/utils"
import { useQuery } from "@tanstack/react-query"
import { ArrowUpRight } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import Link from "next/link"
import { useMemo, useRef, useState } from "react"

type ListingsData = { query: string; items: Opportunity[] }

/** The Discover listings streamed with a reply, if any (validated shape). */
export function discoverListingsOf(annotations: unknown): ListingsData | null {
  if (!Array.isArray(annotations)) return null
  for (const a of annotations) {
    if (
      a &&
      typeof a === "object" &&
      (a as { type?: unknown }).type === "discover-listings" &&
      Array.isArray((a as { items?: unknown }).items)
    ) {
      const items = ((a as { items: unknown[] }).items as Opportunity[])
        .filter(
          (o) => o && typeof o.id === "string" && typeof o.title === "string"
        )
        .slice(0, 6)
      if (items.length)
        return { query: String((a as { query?: unknown }).query ?? ""), items }
    }
  }
  return null
}

/** Which card of a snap row is in view (phones), for the page dots. */
function useSnapRow(count: number) {
  const ref = useRef<HTMLUListElement>(null)
  const [index, setIndex] = useState(0)
  const onScroll = () => {
    const el = ref.current
    const card = el?.firstElementChild as HTMLElement | null
    if (!el || !card) return
    const step = card.offsetWidth + 10
    setIndex(Math.max(0, Math.min(count - 1, Math.round(el.scrollLeft / step))))
  }
  return { ref, index, onScroll }
}

/**
 * Real listings Discover found for the question, under the answer. Numbers
 * match the [1], [2] the reply refers to; each opens the full listing.
 */
export function DiscoverListings({ data }: { data: ListingsData }) {
  const reduce = useReducedMotion()
  const {
    ref: rowRef,
    index: rowIndex,
    onScroll: onRowScroll,
  } = useSnapRow(data.items.length)
  const [selected, setSelected] = useState<Opportunity | null>(null)
  const signedIn = useOrlonAccount().account.state === "signedIn"
  const saved = useQuery({
    queryKey: ["discover-saved"],
    queryFn: discoverApi.saved,
    enabled: signedIn,
    staleTime: 60_000,
    retry: false,
  })
  const savedIds = useMemo(
    () => new Set((saved.data?.items ?? []).map((o) => o.id)),
    [saved.data]
  )
  const categories = useQuery({
    queryKey: ["discover-categories"],
    queryFn: discoverApi.categories,
    staleTime: 10 * 60_000,
    retry: false,
  })
  const labels = useMemo(
    () =>
      new Map((categories.data?.categories ?? []).map((c) => [c.id, c.label])),
    [categories.data]
  )

  return (
    <motion.section
      aria-label="Listings from Discover"
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: EASE_STANDARD, delay: 0.15 }}
      className="not-prose mt-3 flex w-full flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <CompassIcon
            className="text-muted-foreground size-4 shrink-0"
            strokeWidth={1.8}
          />
          <p className="text-sm font-medium">From Discover</p>
          <p className="text-muted-foreground truncate text-xs">
            {data.items.length} real{" "}
            {data.items.length === 1 ? "listing" : "listings"}
          </p>
        </div>
        <Link
          href="/discover"
          className="group/open text-muted-foreground hover:text-foreground -mr-1 inline-flex h-7 shrink-0 items-center gap-1 px-1 text-xs transition-colors duration-(--duration-hover)"
        >
          Open Discover
          <ArrowUpRight
            className="size-3.5 transition-transform duration-(--duration-hover) group-hover/open:translate-x-0.5 group-hover/open:-translate-y-0.5"
            strokeWidth={1.8}
          />
        </Link>
      </div>
      {/* Phones: one swipeable row with page dots; wider screens: a grid. */}
      <ul
        ref={rowRef}
        onScroll={onRowScroll}
        className="grid gap-2.5 max-sm:-mx-4 max-sm:flex max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-4 max-sm:[scrollbar-width:none] max-sm:overflow-x-auto max-sm:overscroll-x-contain max-sm:px-4 sm:grid-cols-2 max-sm:[&::-webkit-scrollbar]:hidden"
      >
        {data.items.map((o, i) => (
          <motion.li
            key={o.id}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.3,
              ease: EASE_STANDARD,
              delay: 0.25 + i * 0.06,
            }}
            className="relative min-w-0 max-sm:w-[80%] max-sm:shrink-0 max-sm:snap-start [&>*:first-child]:h-full"
          >
            <OpportunityCard
              item={o}
              categoryLabel={labels.get(o.category)}
              onOpen={setSelected}
            />
            <span
              aria-hidden
              className="text-muted-foreground/70 pointer-events-none absolute top-2.5 right-2.5 text-[11px] font-medium tabular-nums"
            >
              {i + 1}
            </span>
          </motion.li>
        ))}
      </ul>
      {data.items.length > 1 && (
        <div aria-hidden className="flex justify-center gap-1.5 sm:hidden">
          {data.items.map((o, i) => (
            <span
              key={o.id}
              className={cn(
                "ease-standard h-1.5 rounded-full transition-[width,background-color] duration-300",
                i === rowIndex
                  ? "bg-foreground/70 w-4"
                  : "bg-foreground/20 w-1.5"
              )}
            />
          ))}
        </div>
      )}
      <OpportunityDetail
        item={selected}
        onOpenChange={(open) => !open && setSelected(null)}
        savedIds={savedIds}
        categoryLabel={selected ? labels.get(selected.category) : undefined}
      />
    </motion.section>
  )
}
