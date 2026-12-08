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
  Check,
  ChevronRight,
  ImageIcon,
  Sparkles,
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

export function ModelStatus({ label = "Sending your message" }: { label?: string }) {
  const reduce = useReducedMotion()
  const [visible, setVisible] = useState(label)
  const changedAt = useRef(0)
  // How long Orlon has been working, shown once it is long enough to wonder
  // about. Real time only: the label above it is the real step.
  const [startedAt] = useState(() => Date.now())
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const id = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000
    )
    return () => window.clearInterval(id)
  }, [startedAt])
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
    <div role="status" aria-atomic="true" className="text-muted-foreground flex h-7 min-w-0 items-center gap-2 text-[13.5px]">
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
      {seconds >= 4 && (
        <span aria-hidden className="text-muted-foreground/60 shrink-0 text-xs tabular-nums">
          {seconds}s
        </span>
      )}
    </div>
  )
}

/**
 * One line that says what was done, in place of "Activity · 4": the sites
 * read when there was a search, otherwise the most telling finished step.
 */
function activitySummary(steps: ReturnType<typeof activityHistory>, sites: number) {
  const searched = steps.some((s) => s.phase === "search" || s.phase === "recent" || s.phase === "sources")
  if (searched && sites > 0) return `Searched ${sites} ${sites === 1 ? "site" : "sites"}`
  if (searched) return "Searched the web"
  const appStep = steps.findLast((s) => s.state === "completed" && s.phase === "apps")
  if (appStep) return activityLabel(appStep)
  const telling = steps.find((s) => s.state === "completed" && s.phase !== "understanding")
  return telling ? activityLabel(telling) : "Worked on your request"
}

export function SearchActivity({
  turn,
  live,
  waiting,
  showHistory,
  fallbackLabel = "Sending your message",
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
  const sites = turn ? new Set(turn.sources.map((x) => hostOf(x.url))).size : 0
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
            transition={{ duration: reduce ? 0 : 0.24, ease: EASE_STANDARD }}
            aria-hidden="true"
            className="bg-card/60 border-border/60 relative my-1.5 aspect-square w-full max-w-[min(34rem,68dvh)] overflow-hidden rounded-2xl border shadow-xs md:rounded-[22px]"
          >
            <div aria-hidden className="orlon-develop-aurora pointer-events-none absolute -inset-10" />
            <div aria-hidden className="orlon-develop-grid pointer-events-none absolute inset-0" />
            <div aria-hidden className="orlon-develop pointer-events-none absolute inset-0" />
            {/* Corner crop / registration brackets */}
            <div aria-hidden className="orlon-develop-corners pointer-events-none absolute inset-4">
              <span className="border-foreground/20 absolute top-0 left-0 size-3.5 rounded-tl-[4px] border-t-[1.5px] border-l-[1.5px]" />
              <span className="border-foreground/20 absolute top-0 right-0 size-3.5 rounded-tr-[4px] border-t-[1.5px] border-r-[1.5px]" />
              <span className="border-foreground/20 absolute bottom-0 left-0 size-3.5 rounded-bl-[4px] border-b-[1.5px] border-l-[1.5px]" />
              <span className="border-foreground/20 absolute right-0 bottom-0 size-3.5 rounded-br-[4px] border-r-[1.5px] border-b-[1.5px]" />
            </div>
            {/* Latent bokeh particles */}
            <span aria-hidden className="orlon-develop-mote orlon-develop-mote-1 pointer-events-none absolute" />
            <span aria-hidden className="orlon-develop-mote orlon-develop-mote-2 pointer-events-none absolute" />
            <span aria-hidden className="orlon-develop-mote orlon-develop-mote-3 pointer-events-none absolute" />
            <div className="text-muted-foreground/65 relative flex size-full items-center justify-center">
              <span aria-hidden className="relative grid size-24 place-items-center">
                <span className="orlon-develop-halo absolute inset-0 rounded-full" />
                <span className="orlon-develop-ring border-foreground/12 absolute inset-2 rounded-full border" />
                <span className="orlon-develop-orbit border-foreground/20 absolute inset-3.5 rounded-full border border-dashed" />
                <span className="bg-background/55 border-border/60 relative grid size-12 place-items-center rounded-2xl border shadow-xs backdrop-blur-sm">
                  <ImageIcon className="orlon-develop-icon size-5.5 stroke-[1.6]" />
                  <Sparkles className="orlon-develop-spark text-foreground/75 absolute -top-1.5 -right-1.5 size-3.5 stroke-[1.8]" />
                </span>
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {history && history.length > 0 && (
        <details className="group/activity text-muted-foreground text-[13px]">
          <summary className="hover:text-foreground hover:bg-muted/50 focus-visible:ring-ring -ml-2 inline-flex cursor-pointer list-none items-center gap-1.5 rounded-lg px-2 py-1 outline-none transition-colors duration-(--duration-hover) focus-visible:ring-[3px] max-md:min-h-10 [&::-webkit-details-marker]:hidden">
            <span>{activitySummary(history, sites)}</span>
            <ChevronRight
              aria-hidden
              className="size-3.5 transition-transform duration-(--duration-hover) group-open/activity:rotate-90"
              strokeWidth={1.8}
            />
          </summary>
          <ol className="mt-1 mb-2 flex flex-col gap-1.5 pl-1">
            {history.map((step) => (
              <li key={step.id} className="flex items-center gap-2.5">
                <span
                  aria-hidden
                  className={cn(
                    "grid size-4 shrink-0 place-items-center rounded-full",
                    step.state === "completed" ? "bg-muted text-foreground/70" : "bg-muted/60 text-muted-foreground"
                  )}
                >
                  {step.state === "completed" ? (
                    <Check className="size-2.5" strokeWidth={3} />
                  ) : (
                    <span className="bg-current size-1 rounded-full" />
                  )}
                </span>
                <span className={cn(step.state !== "completed" && "text-muted-foreground/70")}>
                  {activityLabel(step)}
                </span>
              </li>
            ))}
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
          className="text-muted-foreground hover:text-foreground hover:bg-muted/50 group/sources focus-visible:ring-ring -ml-2 inline-flex h-8 items-center gap-2 rounded-lg px-2 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] max-md:min-h-10"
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
        <SheetHeader className="border-border/50 border-b px-5 pt-5 pr-14 pb-4">
          <SheetTitle className="text-base font-medium">Sources</SheetTitle>
          <SheetDescription className="text-[13px]">
            {items.length} {items.length === 1 ? "page" : "pages"} cited in
            this answer
          </SheetDescription>
        </SheetHeader>
        <ol className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3">
          {items.map(({ source, n }) => {
            const host = source.site || hostOf(source.url)
            return (
              <li key={source.url}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="group/source hover:bg-accent focus-visible:ring-ring flex items-start gap-3 rounded-xl p-2.5 no-underline outline-none transition-colors duration-(--duration-hover) focus-visible:ring-[3px]"
                >
                  <span className="relative shrink-0">
                    <SiteMark url={source.url} className="size-8 rounded-lg" />
                    <span className="bg-background text-muted-foreground ring-background absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full text-[9px] font-medium tabular-nums ring-2">
                      {n}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="text-muted-foreground block truncate text-xs">
                      {[host, dateOf(source.published)].filter(Boolean).join(" · ")}
                    </span>
                    <span className="text-foreground mt-0.5 line-clamp-2 text-sm leading-5 font-medium">
                      {source.title || host}
                    </span>
                    {source.snippet && (
                      <span className="text-muted-foreground mt-1 line-clamp-2 text-[13px] leading-5">
                        {source.snippet}
                      </span>
                    )}
                  </span>
                  <ArrowUpRight
                    aria-hidden
                    className="text-muted-foreground mt-0.5 size-4 shrink-0 opacity-0 transition-opacity duration-(--duration-hover) group-hover/source:opacity-100 group-focus-visible/source:opacity-100 max-md:opacity-60"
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
