"use client"

/**
 * Pieces Orlon's web worker writes into answers (its intelligent-ui guide):
 * product and place cards with real pictures, recipes, timers, savings,
 * rankings, places and small dashboards. Before these existed the app showed
 * each of them as a few bare lines of text.
 *
 * Same surface, type scale and quiet chrome as the other Smart UI pieces;
 * the colour lives in the content (pictures, the chart), not the frame.
 */
import { EASE_STANDARD } from "@/lib/motion"
import type {
  DashboardSpec,
  ItemsSpec,
  MapSpec,
  RankSpec,
  RecipeSpec,
  SavingsSpec,
  TimerSpec,
} from "@/lib/orlon-ui/schema"
import { cn } from "@/lib/utils"
import {
  ArrowUpRight,
  BedDouble,
  Car,
  Check,
  MapPin,
  Minus,
  Package,
  Pause,
  Play,
  Plus,
  RotateCcw,
  UtensilsCrossed,
} from "lucide-react"
import { motion } from "motion/react"
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react"
import { Chart } from "./charts"

const TITLE = "text-sm font-medium"
const MUTED = "text-muted-foreground"
const SEGMENT =
  "focus-visible:ring-ring rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"

function Segmented({
  items,
  value,
  onChange,
  label,
}: {
  items: string[]
  value: number
  onChange: (index: number) => void
  label: string
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  // Hooks must run before the early return below, so the length guard comes
  // last in this block.
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    let next = value
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      next = (value + 1) % items.length
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (value - 1 + items.length) % items.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = items.length - 1
    else return
    event.preventDefault()
    onChange(next)
    refs.current[next]?.focus()
  }
  if (items.length < 2) return null
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="bg-muted/60 flex w-fit max-w-full flex-wrap gap-0.5 rounded-lg p-0.5"
    >
      {items.map((item, i) => (
        <button
          key={item}
          ref={(node) => {
            refs.current[i] = node
          }}
          type="button"
          role="radio"
          aria-checked={i === value}
          tabIndex={i === value ? 0 : -1}
          onKeyDown={onKeyDown}
          onClick={() => onChange(i)}
          className={cn(
            SEGMENT,
            i === value
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {item}
        </button>
      ))}
    </div>
  )
}

/* ---------- Item cards with real pictures ---------- */

type Picture = { image: string; thumb: string; page: string | null; site: string }
const pictures = new Map<string, Promise<Picture | null>>()

function pictureFor(name: string, kind: string) {
  const key = `${kind}:${name.toLowerCase()}`
  let found = pictures.get(key)
  if (!found) {
    found = fetch(
      `/api/orlon/item-image?${new URLSearchParams({ name, kind })}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) =>
        d && typeof d.image === "string" && d.image.startsWith("/api/orlon/web-image")
          ? ({
              image: d.image,
              thumb: typeof d.thumb === "string" ? d.thumb : d.image,
              page: typeof d.page === "string" ? d.page : null,
              site: typeof d.site === "string" ? d.site : "",
            } as Picture)
          : null
      )
      .catch(() => null)
    // Bounded like the favicon cache: a long chat must not grow this forever.
    if (pictures.size >= 200) {
      const oldest = pictures.keys().next().value
      if (oldest) pictures.delete(oldest)
    }
    pictures.set(key, found)
  }
  return found
}

const KIND_ICON = {
  product: Package,
  vehicle: Car,
  hotel: BedDouble,
  restaurant: UtensilsCrossed,
  place: MapPin,
  destination: MapPin,
} as const

function ItemCard({
  item,
  kind,
  index,
}: {
  item: ItemsSpec["items"][number]
  kind: ItemsSpec["kind"]
  index: number
}) {
  const [picture, setPicture] = useState<Picture | null | undefined>(undefined)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let alive = true
    // A short stagger keeps three cards from asking all at once.
    const timer = window.setTimeout(() => {
      void pictureFor(item.name, kind).then((p) => alive && setPicture(p))
    }, index * 120)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [item.name, kind, index])

  const product = kind === "product" || kind === "vehicle"
  const Icon = KIND_ICON[kind]
  const href = item.url ?? picture?.page ?? null
  const Wrapper = href ? motion.a : motion.div

  return (
    <Wrapper
      {...(href
        ? { href, target: "_blank", rel: "noopener noreferrer nofollow" }
        : {})}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE_STANDARD, delay: index * 0.05 }}
      className={cn(
        "group/item border-border/60 bg-background/40 flex w-[220px] shrink-0 snap-start flex-col overflow-hidden rounded-xl border @md/smart-ui:w-auto",
        href &&
          "hover:border-border focus-visible:ring-ring outline-none transition-colors duration-(--duration-hover) focus-visible:ring-[3px]"
      )}
    >
      {/* Product photos sit on white the way shops show them; places fill. */}
      <div
        className={cn(
          "relative aspect-[4/3] overflow-hidden",
          product ? "bg-white" : "bg-muted"
        )}
      >
        {picture === undefined && (
          <div aria-hidden className="bg-muted absolute inset-0 animate-pulse" />
        )}
        {picture === null && (
          <div
            aria-hidden
            className="bg-muted text-muted-foreground/60 absolute inset-0 grid place-items-center"
          >
            <Icon className="size-7" strokeWidth={1.4} />
          </div>
        )}
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element -- relayed, verified per item
          <img
            src={picture.thumb}
            alt={item.name}
            loading="lazy"
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => setPicture(null)}
            className={cn(
              "absolute inset-0 size-full transition-[opacity,transform] duration-500 ease-out",
              product ? "object-contain p-3" : "object-cover",
              loaded ? "opacity-100" : "opacity-0",
              href && "group-hover/item:scale-[1.03]"
            )}
          />
        )}
        {item.label && (
          <span className="bg-background/90 text-foreground absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-[11px] font-medium shadow-xs backdrop-blur">
            {item.label}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="line-clamp-2 text-sm leading-5 font-medium text-pretty">
          {item.name}
        </p>
        {item.subtitle && (
          <p className={cn(MUTED, "line-clamp-1 text-xs")}>{item.subtitle}</p>
        )}
        {item.facts.length > 0 && (
          <ul className={cn(MUTED, "mt-0.5 flex flex-col gap-0.5 text-xs")}>
            {item.facts.map((fact) => (
              <li key={fact} className="flex gap-1.5">
                <span aria-hidden>·</span>
                <span className="line-clamp-1">{fact}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          {item.price ? (
            <span className="text-sm font-medium tabular-nums">{item.price}</span>
          ) : (
            <span />
          )}
          {href && (
            <ArrowUpRight
              aria-hidden
              className="text-muted-foreground group-hover/item:text-foreground size-4 shrink-0 transition-[color,transform] duration-(--duration-hover) group-hover/item:translate-x-0.5 group-hover/item:-translate-y-0.5"
              strokeWidth={1.8}
            />
          )}
        </div>
      </div>
    </Wrapper>
  )
}

export function ItemCards({ spec }: { spec: ItemsSpec }) {
  return (
    <div className="flex flex-col gap-3">
      {spec.title && <p className={TITLE}>{spec.title}</p>}
      {/* A swipeable row on phones; a grid once the answer column is wide. */}
      <div className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:-mx-4 sm:px-4 @md/smart-ui:mx-0 @md/smart-ui:grid @md/smart-ui:grid-cols-3 @md/smart-ui:overflow-visible @md/smart-ui:px-0 @md/smart-ui:pb-0 [&::-webkit-scrollbar]:hidden">
        {spec.items.map((item, i) => (
          <ItemCard key={item.name} item={item} kind={spec.kind} index={i} />
        ))}
      </div>
    </div>
  )
}

/* ---------- Recipe ---------- */

const FRACTIONS: [number, string][] = [
  [0.125, "⅛"],
  [0.25, "¼"],
  [1 / 3, "⅓"],
  [0.5, "½"],
  [2 / 3, "⅔"],
  [0.75, "¾"],
]

/** 0.5 → ½, 1.25 → 1¼, 333.3 → 333; amounts read like a cookbook. */
export function formatAmount(value: number) {
  if (value >= 20) return String(Math.round(value))
  const whole = Math.floor(value)
  const rest = value - whole
  const near = FRACTIONS.find(([f]) => Math.abs(rest - f) < 0.04)
  if (rest < 0.04) return String(whole || value.toFixed(1))
  if (near) return `${whole || ""}${near[1]}`
  return value.toFixed(1).replace(/\.0$/, "")
}

export function Recipe({ spec }: { spec: RecipeSpec }) {
  const base = spec.servings || 0
  const [servings, setServings] = useState(base)
  const [have, setHave] = useState<Set<number>>(new Set())
  const [done, setDone] = useState<Set<number>>(new Set())
  const scale = base ? servings / base : 1
  const toggle = (set: Set<number>, i: number) => {
    const next = new Set(set)
    if (next.has(i)) next.delete(i)
    else next.add(i)
    return next
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {spec.title && <p className={TITLE}>{spec.title}</p>}
        {base > 0 && (
          <div className="border-border/60 flex items-center gap-1 rounded-lg border p-0.5">
            <button
              type="button"
              aria-label="Fewer servings"
              disabled={servings <= 1}
              onClick={() => setServings((s) => Math.max(1, s - 1))}
              className="hover:bg-accent focus-visible:ring-ring grid size-7 place-items-center rounded-md outline-none transition-colors focus-visible:ring-[3px] pointer-coarse:size-11 disabled:opacity-40"
            >
              <Minus className="size-3.5" strokeWidth={2} />
            </button>
            <span className="min-w-[5.5rem] text-center text-xs font-medium tabular-nums">
              {servings} {servings === 1 ? "serving" : "servings"}
            </span>
            <button
              type="button"
              aria-label="More servings"
              disabled={servings >= 24}
              onClick={() => setServings((s) => Math.min(24, s + 1))}
              className="hover:bg-accent focus-visible:ring-ring grid size-7 place-items-center rounded-md outline-none transition-colors focus-visible:ring-[3px] pointer-coarse:size-11 disabled:opacity-40"
            >
              <Plus className="size-3.5" strokeWidth={2} />
            </button>
          </div>
        )}
      </div>
      <div className="grid gap-5 @lg/smart-ui:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="Ingredients" className="flex flex-col gap-2">
          <p className={cn(MUTED, "text-xs font-medium")}>Ingredients</p>
          <ul className="flex flex-col">
            {spec.ingredients.map((ing, i) => {
              const on = have.has(i)
              return (
                <li key={`${ing.item}-${i}`}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setHave((s) => toggle(s, i))}
                    className="hover:bg-accent/60 focus-visible:ring-ring -mx-1.5 flex w-[calc(100%+0.75rem)] items-baseline gap-2.5 rounded-md px-1.5 py-1 text-left text-sm outline-none transition-colors focus-visible:ring-[3px]"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "border-border mt-0.5 grid size-4 shrink-0 translate-y-0.5 place-items-center rounded-[5px] border transition-colors",
                        on && "bg-foreground border-foreground text-background"
                      )}
                    >
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    <span className={cn("min-w-0", on && "text-muted-foreground line-through")}>
                      {ing.amount !== null && (
                        <span className="font-medium tabular-nums">
                          {formatAmount(ing.amount * scale)}
                          {ing.unit ? ` ${ing.unit}` : ""}{" "}
                        </span>
                      )}
                      {ing.item}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
        <section aria-label="Method" className="flex flex-col gap-2">
          <p className={cn(MUTED, "text-xs font-medium")}>Method</p>
          <ol className="flex flex-col gap-1">
            {spec.steps.map((step, i) => {
              const on = done.has(i)
              return (
                <li key={i}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setDone((s) => toggle(s, i))}
                    className="hover:bg-accent/60 focus-visible:ring-ring -mx-1.5 flex w-[calc(100%+0.75rem)] gap-3 rounded-md px-1.5 py-1.5 text-left text-sm leading-6 outline-none transition-colors focus-visible:ring-[3px]"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "bg-muted text-muted-foreground mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-medium tabular-nums transition-colors",
                        on && "bg-foreground text-background"
                      )}
                    >
                      {on ? <Check className="size-3" strokeWidth={3} /> : i + 1}
                    </span>
                    <span className={cn(on && "text-muted-foreground")}>{step}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        </section>
      </div>
    </div>
  )
}

/* ---------- Timer ---------- */

function clock(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, "0")
  if (d) return `${d}d ${pad(h)}:${pad(m)}:${pad(sec)}`
  if (h) return `${h}:${pad(m)}:${pad(sec)}`
  return `${pad(m)}:${pad(sec)}`
}

function chime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    ;[0, 0.28].forEach((at) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + at)
      gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.24)
      osc.connect(gain).connect(ctx.destination)
      osc.start(ctx.currentTime + at)
      osc.stop(ctx.currentTime + at + 0.26)
    })
    window.setTimeout(() => void ctx.close(), 1000)
  } catch {
    /* no sound on this device */
  }
  navigator.vibrate?.([120, 80, 120])
}

export function Timer({ spec }: { spec: TimerSpec }) {
  const target = spec.mode === "date" ? Date.parse(spec.target) : 0
  const total = spec.mode === "countdown" ? spec.seconds : 0
  // Elapsed time is kept as a start mark plus what ran before a pause, so a
  // background tab or a slow device never drifts.
  const [running, setRunning] = useState(spec.mode === "date")
  const [before, setBefore] = useState(0)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const rang = useRef(false)

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [running])

  const elapsed = before + (running && startedAt ? (now - startedAt) / 1000 : 0)
  const shown =
    spec.mode === "date"
      ? (target - now) / 1000
      : spec.mode === "countdown"
        ? total - elapsed
        : elapsed
  const finished = spec.mode !== "stopwatch" && shown <= 0

  useEffect(() => {
    if (finished && running && spec.mode === "countdown" && !rang.current) {
      rang.current = true
      chime()
    }
  }, [finished, running, spec.mode])

  const start = () => {
    rang.current = false
    if (finished && spec.mode === "countdown") setBefore(0)
    setStartedAt(Date.now())
    setNow(Date.now())
    setRunning(true)
  }
  const pause = () => {
    setBefore(elapsed)
    setStartedAt(null)
    setRunning(false)
  }
  const reset = () => {
    setBefore(0)
    setStartedAt(null)
    setRunning(false)
    rang.current = false
  }
  const progress =
    spec.mode === "countdown" && total ? Math.min(1, Math.max(0, elapsed / total)) : 0
  const R = 52
  const C = 2 * Math.PI * R

  return (
    <div className="flex flex-col items-center gap-4 py-1">
      {spec.title && <p className={cn(TITLE, "self-start")}>{spec.title}</p>}
      <div className="relative grid size-40 place-items-center">
        {spec.mode === "countdown" && (
          <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r={R} className="stroke-muted" strokeWidth="3" fill="none" />
            <circle
              cx="60"
              cy="60"
              r={R}
              className="stroke-foreground transition-[stroke-dashoffset] duration-300 ease-linear"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={C}
              strokeDashoffset={C * progress}
            />
          </svg>
        )}
        <div className="text-center">
          <p
            role="timer"
            aria-live="off"
            className={cn(
              "font-medium tracking-tight tabular-nums",
              shown >= 86400 ? "text-xl" : "text-3xl",
              finished && "text-muted-foreground"
            )}
          >
            {finished ? "00:00" : clock(shown)}
          </p>
          <p className={cn(MUTED, "mt-0.5 text-xs")}>
            {spec.mode === "date"
              ? finished
                ? "It's time"
                : `until ${new Date(target).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`
              : spec.mode === "stopwatch"
                ? "Stopwatch"
                : finished
                  ? "Done"
                  : running
                    ? "Running"
                    : before
                      ? "Paused"
                      : "Countdown"}
          </p>
        </div>
      </div>
      {spec.mode !== "date" && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={running ? pause : start}
            className="bg-foreground text-background focus-visible:ring-ring flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium outline-none transition-opacity hover:opacity-90 focus-visible:ring-[3px]"
          >
            {running ? (
              <Pause className="size-3.5" strokeWidth={2.2} />
            ) : (
              <Play className="size-3.5" strokeWidth={2.2} />
            )}
            {running ? "Pause" : finished || before ? (finished ? "Restart" : "Resume") : "Start"}
          </button>
          <button
            type="button"
            onClick={reset}
            aria-label="Reset"
            disabled={!before && !running}
            className="border-border/70 hover:bg-accent focus-visible:ring-ring grid size-9 place-items-center rounded-full border outline-none transition-colors focus-visible:ring-[3px] disabled:opacity-40"
          >
            <RotateCcw className="size-3.5" strokeWidth={2} />
          </button>
        </div>
      )}
    </div>
  )
}

/* ---------- Savings ---------- */

export function Savings({ spec }: { spec: SavingsSpec }) {
  const money = (n: number) =>
    new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: spec.currency,
      maximumFractionDigits: 2,
    }).format(n)
  const counted = spec.rows.filter((r) => !r.unverified)
  const saving = counted.reduce(
    (sum, r) => sum + Math.max(0, r.currentPrice - r.alternativePrice),
    0
  )
  const perYear = spec.period === "month" ? saving * 12 : spec.period === "week" ? saving * 52 : null

  return (
    <div className="flex flex-col gap-3">
      {spec.title && <p className={TITLE}>{spec.title}</p>}
      <ul className="divide-border/50 flex flex-col divide-y">
        {spec.rows.map((row) => {
          const diff = row.currentPrice - row.alternativePrice
          return (
            <li
              key={`${row.current}-${row.alternative}`}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 first:pt-0"
            >
              <div className="min-w-0 text-sm">
                <p className="text-muted-foreground truncate">
                  {row.current}{" "}
                  <span className="tabular-nums line-through decoration-1">
                    {money(row.currentPrice)}
                  </span>
                </p>
                <p className="truncate font-medium">
                  {row.alternative}{" "}
                  <span className="tabular-nums">{money(row.alternativePrice)}</span>
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 text-sm font-medium tabular-nums",
                  row.unverified
                    ? "text-muted-foreground"
                    : diff > 0
                      ? "text-success"
                      : "text-muted-foreground"
                )}
              >
                {row.unverified
                  ? "Check price"
                  : diff > 0
                    ? `−${money(diff)}`
                    : "No saving"}
              </span>
            </li>
          )
        })}
      </ul>
      {saving > 0 && (
        <div className="bg-muted/50 flex flex-wrap items-baseline justify-between gap-2 rounded-xl px-3.5 py-3">
          <span className="text-sm">You could save</span>
          <span className="text-right">
            <span className="text-lg font-medium tabular-nums">{money(saving)}</span>
            <span className={cn(MUTED, "text-xs")}>/{spec.period}</span>
            {perYear !== null && (
              <span className={cn(MUTED, "block text-xs tabular-nums")}>
                {money(perYear)} a year
              </span>
            )}
          </span>
        </div>
      )}
      {spec.note && <p className={cn(MUTED, "text-xs")}>{spec.note}</p>}
    </div>
  )
}

/* ---------- Ranking ---------- */

export function Rank({ spec }: { spec: RankSpec }) {
  const [goal, setGoal] = useState(0)
  const rows = useMemo(
    () => [...spec.goals[goal].rows].sort((a, b) => b.score - a.score),
    [spec.goals, goal]
  )
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {(spec.title || spec.question) && (
          <p className={TITLE}>{spec.title || spec.question}</p>
        )}
        <Segmented
          label="Goal"
          items={spec.goals.map((g) => g.name)}
          value={goal}
          onChange={setGoal}
        />
      </div>
      <ol className="flex flex-col gap-2.5">
        {rows.map((row, i) => (
          <li key={row.name} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={cn("min-w-0 truncate", i === 0 && "font-medium")}>
                <span className="text-muted-foreground mr-2 tabular-nums">{i + 1}</span>
                {row.name}
              </span>
              <span className="shrink-0 tabular-nums">
                {row.score}
                <span className={cn(MUTED, "text-xs")}> {spec.scoreLabel}</span>
              </span>
            </div>
            <div className="bg-muted h-1.5 overflow-hidden rounded-full">
              <motion.div
                key={`${goal}-${row.name}`}
                initial={{ width: 0 }}
                animate={{ width: `${row.score}%` }}
                transition={{ duration: 0.5, ease: EASE_STANDARD, delay: i * 0.04 }}
                className={cn(
                  "h-full rounded-full",
                  i === 0 ? "bg-foreground" : "bg-foreground/35"
                )}
              />
            </div>
            {row.note && <p className={cn(MUTED, "text-xs")}>{row.note}</p>}
          </li>
        ))}
      </ol>
      {spec.note && <p className={cn(MUTED, "text-xs")}>{spec.note}</p>}
    </div>
  )
}

/* ---------- Places ---------- */

export function Places({ spec }: { spec: MapSpec }) {
  const search = (label: string) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      spec.near ? `${label}, ${spec.near}` : label
    )}`
  return (
    <div className="flex flex-col gap-3">
      <p className={TITLE}>
        {spec.title || (spec.near ? `Places in ${spec.near}` : "Places")}
      </p>
      <ol className="divide-border/50 flex flex-col divide-y">
        {spec.points.map((point, i) => (
          <li key={point.label}>
            <a
              href={search(point.label)}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="group/place hover:bg-accent/50 focus-visible:ring-ring -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 outline-none transition-colors focus-visible:ring-[3px]"
            >
              <span className="bg-foreground text-background grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-medium tabular-nums">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{point.label}</span>
                {point.note && (
                  <span className={cn(MUTED, "block truncate text-xs")}>{point.note}</span>
                )}
              </span>
              <span className={cn(MUTED, "group-hover/place:text-foreground flex shrink-0 items-center gap-1 text-xs transition-colors")}>
                Map
                <ArrowUpRight className="size-3.5" strokeWidth={1.8} />
              </span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  )
}

/* ---------- Dashboard ---------- */

export function Dashboard({ spec }: { spec: DashboardSpec }) {
  const [metricIndex, setMetricIndex] = useState(0)
  const [periodIndex, setPeriodIndex] = useState(0)
  const metric = spec.metrics[metricIndex]
  const period = metric.periods[Math.min(periodIndex, metric.periods.length - 1)]
  const values = period.values
  const total = values.reduce((a, b) => a + b, 0)
  const peak = Math.max(...values)
  const first = values[0]
  const last = values[values.length - 1]
  const change = first ? ((last - first) / Math.abs(first)) * 100 : null
  const fmt = (n: number) =>
    `${metric.prefix}${n.toLocaleString(undefined, { maximumFractionDigits: 1 })}${metric.unit ? ` ${metric.unit}` : ""}`

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={TITLE}>{spec.title || metric.name}</p>
        <div className="flex flex-wrap gap-2">
          <Segmented
            label="Metric"
            items={spec.metrics.map((m) => m.name)}
            value={metricIndex}
            onChange={(i) => {
              setMetricIndex(i)
              setPeriodIndex(0)
            }}
          />
          <Segmented
            label="Period"
            items={metric.periods.map((p) => p.name)}
            value={periodIndex}
            onChange={setPeriodIndex}
          />
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Total", fmt(total)],
          ["Peak", fmt(peak)],
          [
            "Change",
            change === null
              ? "–"
              : `${change > 0 ? "+" : ""}${change.toFixed(0)}% vs ${period.labels[0]}`,
          ],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className={cn(MUTED, "text-xs")}>{label}</dt>
            <dd className="truncate text-base font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Chart
        spec={{
          type: "chart",
          title: "",
          kind: "area",
          provenance: "user",
          labels: period.labels,
          series: [{ name: metric.name, values }],
          unit: metric.unit,
          xLabel: "",
          yLabel: "",
        }}
      />
    </div>
  )
}
