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
  OrlonActivityStep,
  OrlonSource,
  OrlonTurn,
} from "@/lib/orlon/chat-annotations"
import { cn } from "@/lib/utils"
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Globe,
  Search,
  X,
} from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { createContext, useContext, useMemo, useState } from "react"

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

export function ModelStatus({ label = "Thinking" }: { label?: string }) {
  const reduceMotion = useReducedMotion()

  return (
    <div
      role="status"
      aria-atomic="true"
      className="text-muted-foreground relative flex h-7 w-full min-w-0 items-center text-sm"
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="relative min-w-0 flex-1">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={label}
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.14, ease: EASE_STANDARD }}
            className="shimmer-text block truncate font-medium"
            title={label}
          >
            {label}
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
  )
}

function StepIcon({ step }: { step: OrlonActivityStep }) {
  const box = "grid size-5 shrink-0 place-items-center rounded-full"
  if (step.state === "active") return <span aria-hidden className={box} />
  if (step.state === "failed")
    return (
      <span className={cn(box, "bg-muted text-muted-foreground")}>
        <X className="size-3" strokeWidth={2.4} />
      </span>
    )
  const Icon =
    step.phase === "search"
      ? Search
      : step.phase === "sources"
        ? FileText
        : Check
  return (
    <span className={cn(box, "bg-muted text-foreground/70")}>
      <Icon className="size-3" strokeWidth={2.2} />
    </span>
  )
}

function Steps({ steps }: { steps: OrlonActivityStep[] }) {
  const reduce = useReducedMotion()
  return (
    <ol className="relative flex flex-col gap-2.5">
      <span
        aria-hidden
        className="bg-border/70 absolute top-2.5 bottom-2.5 left-2.5 w-px"
      />
      <AnimatePresence initial={false}>
        {steps.map((step) => (
          <motion.li
            key={step.id}
            layout={!reduce}
            initial={reduce ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: EASE_STANDARD }}
            className="relative flex items-start gap-2.5"
          >
            <StepIcon step={step} />
            <div className="min-w-0 flex-1 pt-px">
              <p
                className={cn(
                  "text-[13px] leading-5",
                  step.state === "active"
                    ? "text-foreground shimmer-text"
                    : "text-muted-foreground"
                )}
              >
                {step.label}
              </p>
              {step.queries.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {step.queries.map((q) => (
                    <span
                      key={q}
                      className="bg-muted/70 text-foreground/80 inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs"
                    >
                      <Search
                        className="text-muted-foreground size-3 shrink-0"
                        strokeWidth={2}
                      />
                      <span className="truncate">{q}</span>
                    </span>
                  ))}
                </div>
              )}
              {step.phase === "search" && step.sources.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {step.sources.slice(0, 6).map((s) => (
                    <span
                      key={s.url}
                      className="inline-flex items-center gap-1.5 text-xs"
                    >
                      <SiteMark url={s.url} className="size-3.5 text-[8px]" />
                      <span className="text-muted-foreground max-w-32 truncate">
                        {hostOf(s.url)}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ol>
  )
}

/**
 * What Orlon did to answer: live while it searches and reads (each query,
 * each page as it opens), then a one-line summary that expands to the same
 * steps. Hidden for answers that never searched.
 */
export function SearchActivity({
  turn,
  live,
  waiting = false,
}: {
  turn: OrlonTurn
  live: boolean
  /** No words of the answer yet: stay open until they start. */
  waiting?: boolean
}) {
  const [open, setOpen] = useState(false)
  const steps = turn.steps.filter((s) => s.phase !== "generation")
  const current = steps.findLast((step) => step.state === "active")
  const working = live && (current || waiting)
  // Nothing to report once done; while waiting for the first words the line
  // still shows, so the reply is never a blank space.
  if (!steps.length && !working) return null

  const queries = [...new Set(steps.flatMap((s) => s.queries))]
  // The indicator says what happened, not how many pages were read; the
  // sources row below is the place for that number.
  const summary =
    turn.research || queries.length ? "Searched the web" : "Looked into it"

  if (working) {
    const writing = turn.steps.some(
      (step) => step.phase === "generation" && step.state === "active"
    )
    const label = current?.label || (writing ? "Writing the reply" : "Thinking")
    return <ModelStatus label={label} />
  }

  return (
    <div className="not-prose w-full">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="text-muted-foreground hover:text-foreground hover:bg-accent/50 ease-standard animate-in fade-in-0 -ml-1.5 inline-flex min-h-7 items-center gap-1.5 rounded-lg px-1.5 text-sm font-medium transition-colors duration-200 motion-reduce:animate-none"
      >
        <Globe className="size-3.5" strokeWidth={1.9} />
        {summary}
        <ChevronDown
          className={cn(
            "size-3.5 transition-transform duration-200",
            open && "rotate-180"
          )}
          strokeWidth={1.9}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: EASE_STANDARD }}
            className="overflow-hidden"
          >
            <div className="pt-2 pb-1 pl-1">
              <Steps steps={steps} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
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
