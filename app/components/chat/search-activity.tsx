"use client"

import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { EASE_STANDARD } from "@/lib/motion"
import type {
  OrlonSource,
  OrlonTurn,
} from "@/lib/orlon/chat-annotations"
import { activityHistory, activityLabel } from "@/lib/orlon/chat-activity"
import { cn } from "@/lib/utils"
import {
  ArrowUpRight,
  ChevronRight,
  ImageIcon,
} from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react"

/* ---------- shared bits ---------- */

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}

// A quiet, deterministic tint for the letter shown when a site has no icon.
function tintOf(host: string) {
  let h = 0
  for (let i = 0; i < host.length; i++) h = (h * 31 + host.charCodeAt(i)) % 360
  return `oklch(0.62 0.09 ${h})`
}

/** Same-origin icon, with a local letter tile when the site has none. */
function faviconOf(url: string) {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null
    const host = parsed.hostname.replace(/^www\./, "")
    return `/api/favicon?host=${encodeURIComponent(host)}`
  } catch {
    return null
  }
}

export function SiteMark({
  url,
  className,
}: {
  url: string
  className?: string
}) {
  const host = hostOf(url)
  const [broken, setBroken] = useState(false)
  const favicon = broken ? null : faviconOf(url)

  return (
    <span
      aria-hidden
      className={cn(
        "grid size-4 shrink-0 place-items-center overflow-hidden rounded-[5px] text-[9px] leading-none font-semibold uppercase",
        favicon
          ? "bg-white ring-1 ring-black/5 dark:ring-white/10"
          : "text-white",
        className
      )}
      style={favicon ? undefined : { background: tintOf(host) }}
    >
      {favicon ? (
        // eslint-disable-next-line @next/next/no-img-element -- a 16px remote favicon; the image optimizer adds no value
        <img
          src={favicon}
          alt=""
          width={16}
          height={16}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="size-full object-contain p-px"
        />
      ) : (
        <span className="leading-none font-semibold uppercase">
          {host.replace(/^(m|en|docs|blog|news)\./, "").charAt(0)}
        </span>
      )}
    </span>
  )
}

function dateOf(value?: string) {
  if (!value) return ""
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
}

/* ---------- live search steps ---------- */

export function ModelStatus({ label = "Understanding your request" }: { label?: string }) {
  const reduce = useReducedMotion()
  const [visible, setVisible] = useState(label)
  const changedAt = useRef(0)
  useEffect(() => {
    if (label === visible) return
    // Coalesce microbursts. A timer may publish only the latest real event.
    const apply = () => {
      changedAt.current = performance.now()
      setVisible(label)
    }
    const remaining = 160 - (performance.now() - changedAt.current)
    if (remaining <= 0) return apply()
    const timer = window.setTimeout(apply, remaining)
    return () => window.clearTimeout(timer)
  }, [label, visible])
  return (
    <div role="status" aria-atomic="true" className="text-muted-foreground flex h-7 min-w-0 items-center gap-2.5 text-[13px]">
      <span aria-hidden className="relative flex size-2 shrink-0 items-center justify-center">
        <span className="bg-foreground/30 absolute inline-flex size-full rounded-full motion-safe:animate-ping" />
        <span className="bg-foreground/70 relative inline-flex size-1.5 rounded-full" />
      </span>
      <span className="sr-only">{visible}</span>
      <span aria-hidden className="relative grid min-w-0 overflow-hidden">
        <AnimatePresence initial={false}>
          <motion.span key={visible}
            initial={reduce ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : -4 }}
            transition={{ duration: reduce ? 0 : 0.16, ease: EASE_STANDARD }}
            className="shimmer-text col-start-1 row-start-1 truncate font-medium"
          >{visible}</motion.span>
        </AnimatePresence>
      </span>
    </div>
  )
}

export function SearchActivity({
  turn,
  live,
  waiting,
  showHistory,
  fallbackLabel = "Understanding your request",
}: {
  turn: OrlonTurn | null
  live: boolean
  waiting: boolean
  showHistory: boolean
  fallbackLabel?: string
}) {
  const reduce = useReducedMotion()
  const current = turn?.steps.findLast((step) => step.state === "active")
  const label = live && current && (waiting || (current.phase !== "generation" && current.phase !== "documentReply"))
    ? activityLabel(current)
    : live && waiting ? fallbackLabel : null
  // Image and 3D generation already show their own result, so their steps are
  // not repeated in the Activity list under the answer.
  const history = !live && showHistory && turn
    ? activityHistory(turn.steps)
    : null
  const isCreatingImage = Boolean(live && waiting && current?.phase === "creation")
  return (
    <>
      <AnimatePresence initial={false}>
        {label && (
          <motion.div key="working" initial={false} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: reduce ? 0 : 0.16, ease: EASE_STANDARD }}
            className="overflow-hidden">
            <ModelStatus label={label} />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {isCreatingImage && (
          <motion.div
            key="image-placeholder"
            initial={reduce ? false : { opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.985 }}
            transition={{ duration: reduce ? 0 : 0.2, ease: EASE_STANDARD }}
            aria-hidden="true"
            className="bg-card/50 border-border/60 relative my-1.5 aspect-square w-full max-w-[min(34rem,68dvh)] overflow-hidden rounded-2xl border md:rounded-[22px]"
          >
            <div
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,transparent_25%,color-mix(in_oklab,var(--foreground)_5%,transparent)_50%,transparent_75%)] bg-[length:220%_100%] motion-safe:animate-[shimmer-sweep_2.6s_linear_infinite]"
            />
            <div className="text-muted-foreground/50 flex size-full items-center justify-center">
              <ImageIcon className="size-7 stroke-[1.5] motion-safe:animate-pulse" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {history && history.length > 0 && (
        <details className="group/activity text-muted-foreground text-xs">
          <summary className="hover:text-foreground inline-flex cursor-pointer list-none items-center gap-1 py-1 transition-colors duration-(--duration-hover) [&::-webkit-details-marker]:hidden">
            <ChevronRight
              aria-hidden
              className="size-3.5 transition-transform duration-(--duration-hover) group-open/activity:rotate-90"
              strokeWidth={1.8}
            />
            <span>Activity</span>
            <span className="text-muted-foreground/70 tabular-nums">
              · {history.length}
            </span>
          </summary>
          <ol className="border-border/70 my-1 ml-1.5 space-y-1 border-l pl-3">
            {history.map((step) => <li key={step.id}>{activityLabel(step)}</li>)}
          </ol>
        </details>
      )}
    </>
  )
}

/* ---------- sources under the answer ---------- */

/** The unique pages in citation order, each with the number the answer used. */
function uniqueSources(sources: OrlonSource[]) {
  const seen = new Set<string>()
  return sources
    .map((source, index) => ({ source, n: index + 1 }))
    .filter(({ source }) => {
      if (!source.url || seen.has(source.url)) return false
      seen.add(source.url)
      return true
    })
}

/**
 * A compact footer: three overlapping site marks, the unique source count,
 * and one chevron. All the detail lives in a side panel or bottom sheet.
 */
export function SourcesRow({ sources }: { sources: OrlonSource[] }) {
  const [open, setOpen] = useState(false)
  const mobile = useBreakpoint(768)
  const items = useMemo(() => uniqueSources(sources), [sources])
  if (!items.length) return null

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label={`${items.length} ${items.length === 1 ? "source" : "sources"}. Open sources`}
          className="text-muted-foreground hover:text-foreground group/sources focus-visible:ring-ring -ml-1 inline-flex h-7 items-center gap-2 rounded-md px-1 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
        >
          <span aria-hidden className="flex items-center">
            {items.slice(0, 3).map(({ source }, index) => (
              <SiteMark
                key={source.url}
                url={source.url}
                className={cn(
                  "ring-background size-4 rounded-full ring-2",
                  index > 0 && "-ml-1.5"
                )}
              />
            ))}
          </span>
          <span className="tabular-nums">
            {items.length} {items.length === 1 ? "source" : "sources"}
          </span>
          <ChevronRight
            aria-hidden
            className="size-3.5 transition-transform duration-(--duration-hover) group-hover/sources:translate-x-0.5"
            strokeWidth={1.8}
          />
        </button>
      </SheetTrigger>
      <SheetContent
        side={mobile ? "bottom" : "right"}
        className={cn(
          "gap-0 p-0",
          mobile &&
            "max-h-[82dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
        )}
      >
        <SheetHeader className="px-5 pt-5 pr-14 pb-3">
          <SheetTitle className="text-base font-medium">Sources</SheetTitle>
          <SheetDescription>
            {items.length} {items.length === 1 ? "page" : "pages"} used in this
            answer
          </SheetDescription>
        </SheetHeader>
        <ol className="divide-border/50 min-h-0 flex-1 divide-y overflow-y-auto px-5 pb-5">
          {items.map(({ source, n }) => {
            const host = source.site || hostOf(source.url)
            return (
              <li key={source.url}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="group/source flex items-start gap-3 py-3 no-underline"
                >
                  <span className="text-muted-foreground w-4 shrink-0 pt-0.5 text-right text-[11px] tabular-nums">
                    {n}
                  </span>
                  <SiteMark url={source.url} className="mt-0.5" />
                  <span className="min-w-0 flex-1">
                    <span className="text-foreground/90 group-hover/source:text-foreground line-clamp-2 text-[13px] leading-5">
                      {source.title || host}
                    </span>
                    <span className="text-muted-foreground mt-0.5 block truncate text-xs">
                      {[host, dateOf(source.published)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {source.snippet && (
                      <span className="text-muted-foreground mt-1 line-clamp-2 text-xs leading-5">
                        {source.snippet}
                      </span>
                    )}
                  </span>
                  <ArrowUpRight
                    aria-hidden
                    className="text-muted-foreground/70 group-hover/source:text-foreground mt-0.5 size-3.5 shrink-0 transition-colors"
                    strokeWidth={1.8}
                  />
                </a>
              </li>
            )
          })}
        </ol>
      </SheetContent>
    </Sheet>
  )
}

/* ---------- inline citations ---------- */

const CitationSources = createContext<OrlonSource[]>([])
export const CitationSourcesProvider = CitationSources.Provider

function sourcePreview(source: OrlonSource) {
  const host = source.site || hostOf(source.url)
  return (
    <>
      <div className="flex items-center gap-1.5">
        <SiteMark url={source.url} />
        <span className="text-muted-foreground truncate text-xs">{host}</span>
        {source.published && (
          <span className="text-muted-foreground ml-auto shrink-0 text-[11px]">
            {dateOf(source.published)}
          </span>
        )}
      </div>
      <p className="mt-1.5 line-clamp-2 text-sm font-medium">
        {source.title || host}
      </p>
      {source.snippet && (
        <p className="text-muted-foreground mt-1 line-clamp-3 text-xs leading-relaxed">
          {source.snippet}
        </p>
      )}
      <a
        href={source.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="text-foreground/85 hover:text-foreground mt-2 inline-flex items-center gap-1 text-xs font-medium"
      >
        Open page
        <ArrowUpRight className="size-3" strokeWidth={1.8} />
      </a>
    </>
  )
}

/**
 * An answer's [n]: a small numbered tag. Desktop shows a hover preview;
 * a phone opens the same preview on tap instead of leaving the answer.
 */
export function CitationChip({ n, href }: { n: number; href: string }) {
  const sources = useContext(CitationSources)
  const mobile = useBreakpoint(768)
  const [open, setOpen] = useState(false)
  const source =
    sources[n - 1]?.url === href
      ? sources[n - 1]
      : sources.find((s) => s.url === href)
  const chip = (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      aria-label={`Source ${n}${source?.title ? `: ${source.title}` : ""}`}
      onClick={(event) => {
        if (mobile && source) {
          event.preventDefault()
          setOpen(true)
        }
      }}
      className="text-muted-foreground hover:bg-accent hover:text-foreground ease-standard bg-muted/50 relative -top-px mx-px inline-grid h-4 min-w-4 place-items-center rounded-[4px] px-1 align-baseline text-[10px] leading-none font-medium tabular-nums no-underline transition-colors duration-(--duration-hover) after:absolute after:-inset-1.5 after:content-['']"
    >
      {n}
    </a>
  )
  if (!source) return chip
  if (mobile) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>{chip}</PopoverTrigger>
        <PopoverContent
          side="top"
          align="center"
          sideOffset={8}
          className="w-72 p-3"
        >
          {sourcePreview(source)}
        </PopoverContent>
      </Popover>
    )
  }
  return (
    <HoverCard openDelay={150} closeDelay={80}>
      <HoverCardTrigger asChild>{chip}</HoverCardTrigger>
      <HoverCardContent side="top" className="w-72 p-3">
        {sourcePreview(source)}
      </HoverCardContent>
    </HoverCard>
  )
}
