"use client"

import { edgeMask, useScrollEdges } from "@/app/hooks/use-scroll-edges"
import type { SavedModel } from "@/lib/create3d/types"
import { EASE_STANDARD } from "@/lib/motion"
import { cn } from "@/lib/utils"
import {
  Box,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Loader2,
} from "lucide-react"
import { motion } from "motion/react"
import { useRef, useState } from "react"

function dateOf(value: string) {
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

function Thumb({ model }: { model: SavedModel }) {
  const [broken, setBroken] = useState(false)
  return model.thumb && !broken ? (
    // eslint-disable-next-line @next/next/no-img-element -- a stored data URL
    <img
      src={model.thumb}
      alt=""
      loading="lazy"
      onError={() => setBroken(true)}
      className="ease-standard size-full object-cover transition-transform duration-500 group-hover/model:scale-[1.04] motion-reduce:group-hover/model:scale-100"
    />
  ) : (
    <Box className="text-muted-icon size-7" strokeWidth={1.4} />
  )
}

function ModelCard({
  model,
  index,
  onOpen,
  row,
}: {
  model: SavedModel
  index: number
  onOpen: (id: string) => Promise<void>
  row?: boolean
}) {
  const [opening, setOpening] = useState(false)
  return (
    <motion.li
      initial={{ opacity: 0, ...(row ? { x: 12 } : { y: 12 }) }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{
        duration: 0.32,
        ease: EASE_STANDARD,
        delay: Math.min(index, 5) * 0.04,
      }}
      className={cn("min-w-0", row && "w-[42%] shrink-0 snap-start")}
    >
      <motion.button
        type="button"
        disabled={opening}
        aria-label={`Open ${model.name}`}
        whileTap={{ scale: 0.98 }}
        onClick={async () => {
          setOpening(true)
          try {
            await onOpen(model.id)
          } finally {
            setOpening(false)
          }
        }}
        className="group/model focus-visible:ring-ring flex w-full flex-col gap-2 rounded-2xl text-left outline-none focus-visible:ring-[3px]"
      >
        <span className="bg-muted/60 dark:bg-muted/30 border-border/40 ease-standard group-hover/model:border-border relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-2xl border transition-[translate,border-color,box-shadow] duration-(--duration-hover) group-hover/model:-translate-y-0.5 group-hover/model:shadow-[0_12px_28px_-14px_rgb(0_0_0/0.55)] motion-reduce:group-hover/model:translate-y-0">
          <Thumb model={model} />
          {opening && (
            <span className="bg-background/50 absolute inset-0 grid place-items-center backdrop-blur-sm">
              <Loader2 className="size-5 animate-spin" strokeWidth={2} />
            </span>
          )}
        </span>
        <span className="flex min-w-0 items-baseline justify-between gap-2 px-0.5">
          <span className="text-foreground/90 group-hover/model:text-foreground truncate text-[13px] transition-colors">
            {model.name}
          </span>
          <span className="text-muted-foreground shrink-0 text-[11px] tabular-nums">
            {dateOf(model.created_at)}
          </span>
        </span>
      </motion.button>
    </motion.li>
  )
}

/**
 * Your recent builds under the home composer, like the images under Create
 * image's: a grid on desktop, one swipeable row on phones. Real saves only,
 * hidden when there are none; "See all" opens the full library.
 */
export function ModelsStrip({
  models,
  onOpen,
  onSeeAll,
  variant = "grid",
  className,
  loading = false,
}: {
  models: SavedModel[]
  onOpen: (id: string) => Promise<void>
  onSeeAll: () => void
  variant?: "grid" | "row"
  className?: string
  /** First visit, nothing on this device yet: hold the row's space. */
  loading?: boolean
}) {
  const rowRef = useRef<HTMLUListElement>(null)
  const edges = useScrollEdges(rowRef, [models.length])
  const row = variant === "row"
  // The home strip opens with one row, like Create image's community
  // gallery; the full set stays one click away without leaving the page.
  const [expanded, setExpanded] = useState(false)
  const collapsedCount = row ? 10 : 3
  const canExpand = !row && models.length > collapsedCount
  if (!models.length && loading) {
    return (
      <section
        aria-busy
        aria-label="Your models"
        className={cn(
          "flex w-full flex-col",
          row
            ? "gap-2.5"
            : "mx-auto mt-10 max-w-[720px] gap-3 px-6 pb-16 @3xl/main:md:px-0",
          className
        )}
      >
        <div
          className={cn(
            "bg-muted/60 h-4 w-24 animate-pulse rounded-full",
            row && "mx-4"
          )}
        />
        <div
          className={
            row
              ? "flex gap-2.5 overflow-hidden px-4"
              : "grid grid-cols-2 gap-3 md:grid-cols-3"
          }
        >
          {Array.from({ length: 3 }, (_, i) => (
            <div
              key={i}
              className={cn("flex flex-col gap-2", row && "w-[42%] shrink-0")}
            >
              <div className="bg-muted/50 dark:bg-muted/30 aspect-[4/3] animate-pulse rounded-2xl" />
              <div className="bg-muted/50 h-3 w-2/3 animate-pulse rounded-full" />
            </div>
          ))}
        </div>
      </section>
    )
  }
  if (!models.length) return null
  const shown = models.slice(0, expanded ? models.length : collapsedCount)

  return (
    <section
      aria-label="Your models"
      className={cn(
        "flex w-full flex-col",
        row
          ? "gap-2.5"
          : "mx-auto mt-10 max-w-[720px] gap-3 px-6 pb-16 @3xl/main:md:px-0",
        className
      )}
    >
      <div
        className={cn("flex items-center justify-between gap-3", row && "px-4")}
      >
        <h2 className="text-muted-foreground text-[13px] md:text-sm">
          Your models
          <span className="text-muted-foreground/70 ml-1.5 tabular-nums">
            {models.length}
          </span>
        </h2>
        <button
          type="button"
          onClick={onSeeAll}
          className="text-muted-foreground hover:text-foreground hover:bg-accent/60 group/all focus-visible:ring-ring ease-standard -mr-2 inline-flex h-7 items-center gap-0.5 rounded-full px-2.5 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
        >
          See all
          <ChevronRight
            className="size-3.5 transition-transform duration-(--duration-hover) group-hover/all:translate-x-0.5"
            strokeWidth={1.8}
          />
        </button>
      </div>
      <ul
        ref={rowRef}
        className={
          row
            ? "flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-2.5 overflow-x-auto overscroll-x-contain px-4 [&::-webkit-scrollbar]:hidden"
            : "grid grid-cols-2 gap-3 md:grid-cols-3"
        }
        style={row ? { maskImage: edgeMask(edges, "1.5rem") } : undefined}
      >
        {shown.map((m, i) => (
          <ModelCard key={m.id} model={m} index={i} onOpen={onOpen} row={row} />
        ))}
      </ul>
      {canExpand && (
        <div className="flex justify-center">
          <motion.button
            type="button"
            aria-expanded={expanded}
            whileTap={{ scale: 0.96 }}
            onClick={() => setExpanded((v) => !v)}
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
