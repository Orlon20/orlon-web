"use client"

import { SuccessCheck } from "@/app/components/chat/success-check"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toast"
import { copyText } from "@/lib/clipboard"
import { EASE_STANDARD } from "@/lib/motion"
import {
  composeInChat,
  isSubmitting,
  submitToChat,
} from "@/lib/orlon-ui/actions"
import {
  parseSpec,
  type AccordionSpec,
  type CalculatorSpec,
  type CalloutSpec,
  type ChoicesSpec,
  type CompareSpec,
  type DraftSpec,
  type FlowSpec,
  type FlowStage,
  type FollowupsSpec,
  type GallerySpec,
  type PaletteSpec,
  type PicksSpec,
  type QuizSpec,
  type StatsSpec,
  type StepsSpec,
  type TimelineSpec,
  type UiSpec,
} from "@/lib/orlon-ui/schema"
import { useCanvas } from "@/lib/orlon-ui/canvas"
import { useSmartUiScope } from "@/lib/orlon-ui/scope"
import { cn } from "@/lib/utils"
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  CornerDownRight,
  Download,
  Info,
  Lightbulb,
  Loader2,
  Maximize2,
  Minus,
  PanelRight,
  Pencil,
  Plus,
  X,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { BrandLogo } from "./brand-logo"
import { Chart } from "./charts"
import {
  Dashboard,
  ItemCards,
  Places,
  Rank,
  Recipe,
  Savings,
  Timer,
} from "./rich-pieces"

// One solid surface for every Smart UI card: a surface step and a hairline,
// no glass, glow or inner highlight. Padding is 16 on phones, 20 on desktop.
const SURFACE =
  "not-prose @container/smart-ui bg-card border-border my-5 w-full min-w-0 rounded-2xl border p-4 [overflow-wrap:anywhere] sm:p-5"

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null)
  const copy = async (text: string, key = "default") => {
    if (await copyText(text)) {
      setCopied(key)
      window.setTimeout(() => setCopied(null), 1600)
    } else {
      toast({ title: "Couldn't copy that.", status: "error" })
    }
  }
  return { copied, copy }
}

/* ---------- Calculator ---------- */

function Calculator({ spec }: { spec: CalculatorSpec }) {
  const radioId = useId()
  const [values, setValues] = useState(() =>
    Object.fromEntries(spec.inputs.map((i) => [i.id, i.value]))
  )
  const results = spec.outputs.map((o) => o.formula(values))
  const show = (n: number, o: CalculatorSpec["outputs"][number]) =>
    Number.isFinite(n)
      ? `${o.prefix}${n.toLocaleString(undefined, { minimumFractionDigits: o.decimals, maximumFractionDigits: o.decimals })}${o.suffix ? ` ${o.suffix}` : ""}`
      : "–"
  return (
    <div className="flex flex-col gap-3">
      {spec.title && <p className="text-sm font-medium">{spec.title}</p>}
      <div className="flex flex-col gap-3">
        {spec.inputs.map((input) => {
          const value = values[input.id]
          const set = (v: number) =>
            setValues((all) => ({ ...all, [input.id]: v }))
          if (input.options) {
            return (
              <div key={input.id} className="flex flex-col gap-2">
                <span className="text-muted-foreground text-xs">
                  {input.label}
                </span>
                <div className="bg-muted/60 relative isolate flex w-fit max-w-full flex-wrap gap-0.5 rounded-xl p-1" role="group" aria-label={input.label}>
                  {input.options.map((o) => (
                    <button
                      key={o.label}
                      type="button"
                      aria-pressed={value === o.value}
                      onClick={() => set(o.value)}
                      className={cn(
                        "focus-visible:ring-ring relative min-h-8 min-w-0 rounded-lg px-2.5 py-1 text-xs transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11",
                        value === o.value
                          ? "text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {value === o.value && (
                        <motion.span
                          layoutId={`${radioId}-${input.id}`}
                          className="bg-selected absolute inset-0 -z-10 rounded-lg"
                        />
                      )}
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )
          }
          const min = input.min ?? 0
          const max = input.max ?? Math.max(10, (input.value || 1) * 4)
          return (
            <label key={input.id} className="flex flex-col gap-1.5">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-muted-foreground text-xs">
                  {input.label}
                </span>
                <span className="text-muted-foreground flex shrink-0 items-center gap-1 text-sm tabular-nums">
                  {input.prefix}
                  <Input
                    type="number"
                    value={Number.isFinite(value) ? value : ""}
                    min={min}
                    max={max}
                    step={input.step ?? "any"}
                    onChange={(e) => set(Number(e.target.value))}
                    className="text-foreground bg-muted/50 dark:bg-muted/40 min-h-8 w-20 border-transparent px-2 text-right text-base font-medium shadow-none pointer-coarse:min-h-11 sm:w-24 md:text-sm"
                    aria-label={input.label}
                  />
                  {input.suffix}
                </span>
              </span>
              <input
                type="range"
                min={min}
                max={max}
                step={input.step ?? (max - min) / 200}
                value={Math.min(max, Math.max(min, value))}
                onChange={(e) => set(Number(e.target.value))}
                className="orlon-range w-full"
                style={
                  {
                    "--fill": `${((Math.min(max, Math.max(min, value || 0)) - min) / (max - min || 1)) * 100}%`,
                  } as React.CSSProperties
                }
                aria-hidden
                tabIndex={-1}
              />
            </label>
          )
        })}
      </div>
      <div
        className={cn(
          "border-border/50 grid gap-x-6 gap-y-3 border-t pt-3",
          spec.outputs.length > 1 && "grid-cols-2"
        )}
      >
        {spec.outputs.map((o, i) => (
          <div key={o.label} className="flex min-w-0 flex-col gap-0.5">
            <span className="text-muted-foreground text-xs">{o.label}</span>
            <motion.span
              key={show(results[i], o)}
              initial={{ opacity: 0.4, y: 2 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className={cn(
                "font-semibold tracking-tight tabular-nums",
                i === 0 ? "text-2xl max-sm:text-xl" : "text-xl max-sm:text-lg"
              )}
            >
              {show(results[i], o)}
            </motion.span>
          </div>
        ))}
      </div>
      {spec.note && (
        <p className="text-muted-foreground text-xs">{spec.note}</p>
      )}
    </div>
  )
}

/* ---------- Checklist ---------- */

function hashOf(text: string) {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

function Steps({ spec }: { spec: StepsSpec }) {
  // Ticks are kept on this device for this exact checklist.
  const key = `orlon-ui:steps:${hashOf(JSON.stringify(spec))}`
  const [done, setDone] = useState<number[]>([])
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]")
      if (Array.isArray(saved)) setDone(saved.filter(Number.isInteger))
    } catch {
      /* private mode: start fresh */
    }
  }, [key])
  const toggle = (i: number) =>
    setDone((all) => {
      const next = all.includes(i) ? all.filter((x) => x !== i) : [...all, i]
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        /* not saved */
      }
      return next
    })
  const progress = done.length / spec.items.length
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">{spec.title || "Checklist"}</p>
        <span
          className={cn(
            "text-xs tabular-nums transition-colors",
            done.length === spec.items.length
              ? "text-foreground font-medium"
              : "text-muted-foreground"
          )}
        >
          {done.length === spec.items.length
            ? "All done"
            : `${done.length} of ${spec.items.length} done`}
        </span>
      </div>
      <div className="bg-foreground/10 h-1.5 overflow-hidden rounded-full">
        <motion.div
          className="bg-foreground h-full rounded-full"
          initial={false}
          animate={{ width: `${progress * 100}%` }}
          transition={{ duration: 0.3, ease: EASE_STANDARD }}
        />
      </div>
      <ul className="flex flex-col gap-0.5">
        {spec.items.map((item, i) => {
          const checked = done.includes(i)
          return (
            <li key={i}>
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggle(i)}
                className="group/check hover:bg-accent ease-standard focus-visible:ring-ring flex w-full items-start gap-3 rounded-lg px-2 py-1.5 text-left transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] max-sm:py-2.5"
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full border transition-colors duration-(--duration-select)",
                    checked
                      ? "bg-foreground border-foreground text-background"
                      : "border-foreground/25 group-hover/check:border-foreground/45"
                  )}
                >
                  <AnimatePresence>
                    {checked && (
                      <motion.span
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.4, opacity: 0 }}
                      >
                        <Check className="size-3" strokeWidth={3} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
                <span className="flex min-w-0 flex-col">
                  <span
                    className={cn(
                      "text-sm transition-colors",
                      checked && "text-muted-foreground line-through"
                    )}
                  >
                    {item.title}
                  </span>
                  {item.detail && (
                    <span className="text-muted-foreground text-xs">
                      {item.detail}
                    </span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/* ---------- Flow diagram ---------- */

function FlowBox({ stage }: { stage: FlowStage }) {
  return (
    <div className="bg-muted/40 dark:bg-muted/30 flex min-w-0 flex-1 flex-col items-center rounded-lg px-2.5 py-2 text-center">
      <span className="text-sm font-medium">{stage.title}</span>
      {stage.detail && (
        <span className="text-muted-foreground text-xs">{stage.detail}</span>
      )}
    </div>
  )
}

/** A short downward connector with an arrow head. */
function FlowArrow() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 10 22"
      className="text-foreground/30 h-[22px] w-2.5 shrink-0"
    >
      <path d="M5 0v19" stroke="currentColor" strokeWidth="1.25" />
      <path
        d="M2 16.5 5 20l3-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Where a step splits into parallel stages (or joins back up). */
function FlowFork({ count, join }: { count: number; join?: boolean }) {
  const edge = `${50 / count}%`
  return (
    <div aria-hidden className="relative h-3 w-full">
      <span
        className={cn(
          "bg-foreground/30 absolute h-px",
          join ? "bottom-0" : "top-0"
        )}
        style={{ left: edge, right: edge }}
      />
      {Array.from({ length: count }, (_, k) => (
        <span
          key={k}
          className="bg-foreground/30 absolute top-0 h-full w-px"
          style={{ left: `${((k + 0.5) / count) * 100}%` }}
        />
      ))}
    </div>
  )
}

/** Phones: a numbered vertical stepper; parallel stages sit together. */
function FlowStepper({ spec }: { spec: FlowSpec }) {
  const last = spec.steps.length - 1
  return (
    <ol className="flex flex-col">
      {spec.steps.map((step, i) => (
        <motion.li
          key={i}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE_STANDARD, delay: i * 0.05 }}
          className="flex gap-2.5"
        >
          <span aria-hidden className="flex w-6 shrink-0 flex-col items-center">
            <span className="bg-muted text-foreground/80 grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-medium tabular-nums">
              {i + 1}
            </span>
            {i < last && <span className="bg-foreground/15 my-1 w-px flex-1" />}
          </span>
          <div className={cn("min-w-0 flex-1 pt-0.5", i < last && "pb-2.5")}>
            {Array.isArray(step) ? (
              <>
                <p className="text-muted-foreground mb-1.5 text-xs">
                  At the same time
                </p>
                <ul className="flex flex-col gap-1.5">
                  {step.map((s, k) => (
                    <li key={k} className="border-border/50 border-l pl-3">
                      <p className="text-sm font-medium">{s.title}</p>
                      {s.detail && (
                        <p className="text-muted-foreground text-xs">
                          {s.detail}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p className="text-sm font-medium">{step.title}</p>
                {step.detail && (
                  <p className="text-muted-foreground text-[13px]">
                    {step.detail}
                  </p>
                )}
              </>
            )}
          </div>
        </motion.li>
      ))}
    </ol>
  )
}

function Flow({ spec }: { spec: FlowSpec }) {
  return (
    <>
      <div className="sm:hidden">
        {spec.title && <p className="mb-3 text-sm font-medium">{spec.title}</p>}
        <FlowStepper spec={spec} />
      </div>
      <FlowDiagram spec={spec} />
    </>
  )
}

function FlowDiagram({ spec }: { spec: FlowSpec }) {
  return (
    <div className="flex flex-col items-center max-sm:hidden">
      {spec.title && (
        <p className="mb-3 self-start text-sm font-medium">{spec.title}</p>
      )}
      {spec.steps.map((step, i) => {
        const group = Array.isArray(step)
        const next = spec.steps[i + 1]
        return (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE_STANDARD, delay: i * 0.06 }}
            className="flex w-full max-w-md flex-col items-center pt-1"
          >
            {i > 0 && <FlowArrow />}
            {group ? (
              <>
                <FlowFork count={step.length} />
                <div className="flex w-full gap-2 pt-1">
                  {step.map((s, k) => (
                    <FlowBox key={k} stage={s} />
                  ))}
                </div>
                {next && <FlowFork count={step.length} join />}
              </>
            ) : (
              <FlowBox stage={step} />
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

/* ---------- Smaller pieces ---------- */

function Stats({ spec }: { spec: StatsSpec }) {
  return (
    <div className="flex flex-col gap-3">
      {spec.title && <p className="text-sm font-medium">{spec.title}</p>}
      <div className="grid grid-cols-2 gap-x-4 gap-y-4 @sm/smart-ui:grid-cols-3">
        {spec.items.map((s, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE_STANDARD, delay: i * 0.04 }}
            className="border-border/50 flex min-w-0 flex-col border-t pt-2.5 max-sm:odd:last:col-span-2"
          >
            <span className="text-muted-foreground text-xs">
              {s.label}
            </span>
            <span className="mt-0.5 text-xl leading-7 font-medium tracking-[-0.01em] tabular-nums">
              {s.value}
            </span>
            {s.detail && (
              <span className="text-muted-foreground mt-0.5 text-xs leading-4">
                {s.detail}
              </span>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  )
}

/** "$1,099", "18 h", "45%": currency units lead, the rest follow. */
function withUnit(v: string | number, unit: string) {
  if (typeof v !== "number") return v
  const n = v.toLocaleString()
  if (!unit) return n
  if (/^[$€£¥₹]$/.test(unit)) return `${unit}${n}`
  return unit === "%" ? `${n}%` : `${n} ${unit}`
}

/** Which card of a snap row is in view, for the page dots. */
function useSnapIndex(count: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const onScroll = () => {
    const el = ref.current
    if (!el) return
    const card = el.firstElementChild as HTMLElement | null
    const step = card ? card.offsetWidth + 10 : el.clientWidth
    setIndex(Math.max(0, Math.min(count - 1, Math.round(el.scrollLeft / step))))
  }
  return { ref, index, onScroll }
}

function Dots({ count, index }: { count: number; index: number }) {
  return (
    <div aria-hidden className="flex justify-center gap-1.5">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn(
            "ease-standard h-1.5 rounded-full transition-[width,background-color] duration-300",
            i === index ? "bg-foreground/70 w-4" : "bg-foreground/20 w-1.5"
          )}
        />
      ))}
    </div>
  )
}

/** Phones, three or more options: one swipeable card per option. */
function CompareCards({
  spec,
  picked,
  best,
}: {
  spec: CompareSpec
  picked: number
  best: (row: CompareSpec["rows"][number]) => number
}) {
  const { ref, index, onScroll } = useSnapIndex(spec.options.length)
  return (
    <div className="flex flex-col gap-2.5">
      <div
        ref={ref}
        onScroll={onScroll}
        className="flex w-full min-w-0 snap-x snap-mandatory gap-2.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {spec.options.map((o, i) => (
          <article
            key={o.name}
            className={cn(
              "border-border/50 flex w-[84%] shrink-0 snap-start flex-col gap-2.5 border-t pt-3",
              i === picked && "border-foreground/40"
            )}
          >
            <div>
              {i === picked && (
                <span className="text-foreground/80 mb-1 inline-flex items-center gap-1 text-[11px] font-medium">
                  <Check className="size-3" strokeWidth={2.6} />
                  Orlon&apos;s pick
                </span>
              )}
              <p className="text-[15px] font-medium">{o.name}</p>
              {o.summary && (
                <p className="text-muted-foreground text-[13px]">{o.summary}</p>
              )}
            </div>
            <dl className="divide-border/50 flex flex-col divide-y text-sm">
              {spec.rows.map((row) => {
                const win = best(row) === i
                return (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <dt className="text-muted-foreground text-[13px]">
                      {row.label}
                    </dt>
                    <dd
                      className={cn(
                        "flex items-center gap-1.5 text-right tabular-nums",
                        win && "font-medium"
                      )}
                    >
                      {withUnit(row.values[i], row.unit)}
                      {win && (
                        <span className="bg-success/15 text-success grid size-4 place-items-center rounded-full">
                          <Check className="size-2.5" strokeWidth={3} />
                        </span>
                      )}
                    </dd>
                  </div>
                )
              })}
            </dl>
            {(o.pros.length > 0 || o.cons.length > 0) && (
              <ul className="flex flex-col gap-1 text-[13px]">
                {o.pros.map((p) => (
                  <li key={p} className="flex items-start gap-2">
                    <Plus
                      className="text-success mt-0.5 size-3.5 shrink-0"
                      strokeWidth={2.4}
                    />
                    {p}
                  </li>
                ))}
                {o.cons.map((c) => (
                  <li
                    key={c}
                    className="text-muted-foreground flex items-start gap-2"
                  >
                    <Minus
                      className="text-destructive/80 mt-0.5 size-3.5 shrink-0"
                      strokeWidth={2.4}
                    />
                    {c}
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
      <Dots count={spec.options.length} index={index} />
    </div>
  )
}

function Compare({ spec }: { spec: CompareSpec }) {
  const best = (row: CompareSpec["rows"][number]) => {
    const nums = row.values.map((v) => (typeof v === "number" ? v : null))
    if (!row.better || nums.some((n) => n === null)) return -1
    const pick =
      row.better === "high"
        ? Math.max(...(nums as number[]))
        : Math.min(...(nums as number[]))
    // A tie has no winner.
    return nums.filter((n) => n === pick).length > 1 ? -1 : nums.indexOf(pick)
  }
  const picked = spec.options.findIndex((o) => same(o.name, spec.pick))
  const cols = spec.options.length
  // Three or more side by side don't fit a phone: swipe between them there.
  const cards = cols > 2
  return (
    <div className="flex flex-col gap-3">
      {spec.title && <p className="text-sm font-medium">{spec.title}</p>}
      {cards && (
        <div className="@sm/smart-ui:hidden">
          <CompareCards spec={spec} picked={picked} best={best} />
        </div>
      )}
      <div
        className={cn("overflow-x-auto overscroll-x-contain", cards && "hidden @sm/smart-ui:block")}
      >
        <table
          className="w-full table-fixed border-separate border-spacing-0 text-sm"
          // Two options fit a phone; more scroll sideways instead of squeezing.
          style={{ minWidth: cols > 2 ? 100 + cols * 120 : undefined }}
        >
          <colgroup>
            <col className="w-[24%] sm:w-[28%]" />
            {spec.options.map((o) => (
              <col key={o.name} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th />
              {spec.options.map((o, i) => (
                <th
                  key={o.name}
                  className="px-2.5 pt-3 pb-2 text-left align-bottom font-medium sm:px-3"
                >
                  {i === picked && (
                    <span className="text-foreground/80 mb-1 inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap">
                      <Check className="size-3" strokeWidth={2.6} />
                      Pick
                    </span>
                  )}
                  <span className="line-clamp-2 block leading-snug">
                    {o.name}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {spec.rows.map((row) => {
              const b = best(row)
              return (
                <tr key={row.label}>
                  <th scope="row" className="text-muted-foreground border-border/50 border-t py-2.5 pr-3 text-left text-xs font-normal">
                    {row.label}
                  </th>
                  {row.values.map((v, i) => (
                    <td
                      key={i}
                      className={cn(
                        "border-border/50 border-t px-2.5 py-2.5 tabular-nums sm:px-3",
                        b === -1 || i === b
                          ? "text-foreground"
                          : "text-muted-foreground",
                        i === b && "font-medium"
                      )}
                    >
                      <span className="flex flex-wrap items-center gap-1.5">
                        {withUnit(v, row.unit)}
                        {i === b && (
                          <span
                            title="Best"
                            className="bg-success/15 text-success grid size-4 place-items-center rounded-full"
                          >
                            <Check aria-hidden className="size-2.5" strokeWidth={3} />
                            <span className="sr-only">Best</span>
                          </span>
                        )}
                      </span>
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {spec.options.some((o) => o.pros.length || o.cons.length) && (
        <div
          className={cn(
            "grid gap-x-6 gap-y-5 sm:grid-cols-2",
            cards && "hidden @sm/smart-ui:grid"
          )}
        >
          {spec.options.map((o, i) => (
            <div
              key={o.name}
              className={cn(
                "border-border/50 flex flex-col gap-2 border-t pt-3 text-sm",
                i === picked && "border-foreground/40"
              )}
            >
              <div>
                <p className="font-medium">{o.name}</p>
                {o.summary && (
                  <p className="text-muted-foreground text-xs">{o.summary}</p>
                )}
              </div>
              <ul className="flex flex-col gap-1 text-[13px]">
                {o.pros.map((p) => (
                  <li key={p} className="flex items-start gap-2">
                    <Plus
                      className="text-success mt-0.5 size-3.5 shrink-0"
                      strokeWidth={2.4}
                    />
                    {p}
                  </li>
                ))}
                {o.cons.map((c) => (
                  <li
                    key={c}
                    className="text-muted-foreground flex items-start gap-2"
                  >
                    <Minus
                      className="text-destructive/80 mt-0.5 size-3.5 shrink-0"
                      strokeWidth={2.4}
                    />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Timeline({ spec }: { spec: TimelineSpec }) {
  const last = spec.events.length - 1
  return (
    <div className="flex flex-col gap-3">
      {spec.title && <p className="text-sm font-medium">{spec.title}</p>}
      <ol className="flex flex-col">
        {spec.events.map((e, i) => (
          <motion.li
            key={i}
            initial={{ opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, ease: EASE_STANDARD, delay: i * 0.05 }}
            className="relative flex gap-3.5"
          >
            <span
              aria-hidden
              className="relative flex w-3 shrink-0 flex-col items-center"
            >
              <span
                className={cn(
                  "ring-card relative z-10 mt-1.5 size-2.5 shrink-0 rounded-full ring-4",
                  i === last ? "bg-foreground" : "bg-foreground/45"
                )}
              />
              {i < last && (
                <span className="bg-foreground/15 absolute top-3 -bottom-1.5 w-px" />
              )}
            </span>
            <div className={cn("min-w-0 flex-1", i < last && "pb-3")}>
              {e.when && (
                <p className="text-muted-foreground text-xs font-medium tabular-nums">
                  {e.when}
                </p>
              )}
              <p className="text-sm font-medium">{e.title}</p>
              {e.detail && (
                <p className="text-muted-foreground text-[13px]">{e.detail}</p>
              )}
            </div>
          </motion.li>
        ))}
      </ol>
    </div>
  )
}

function Quiz({ spec }: { spec: QuizSpec }) {
  const [chosen, setChosen] = useState<number | null>(null)
  const answered = chosen !== null
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium">{spec.question || spec.title}</p>
        <span className="text-muted-foreground shrink-0 text-xs">Quiz</span>
      </div>
      <div className="flex flex-col gap-1.5">
        {spec.options.map((o, i) => {
          const right = answered && i === spec.answer
          const wrong = chosen === i && i !== spec.answer
          return (
            <button
              key={i}
              type="button"
              disabled={answered}
              onClick={() => setChosen(i)}
              className={cn(
                "bg-muted/40 ease-standard focus-visible:ring-ring flex items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-[background-color,opacity,scale] duration-(--duration-hover) outline-none focus-visible:ring-[3px] disabled:cursor-default max-sm:min-h-12 max-sm:text-[15px]",
                !answered && "hover:bg-accent active:scale-[0.995]",
                right && "bg-success/10 ring-success/30 ring-1",
                wrong && "bg-destructive/10 ring-destructive/30 ring-1",
                answered && !right && !wrong && "opacity-55"
              )}
            >
              <span
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-lg text-xs font-medium transition-colors",
                  right
                    ? "bg-success text-success-foreground"
                    : wrong
                      ? "bg-destructive text-destructive-foreground"
                      : "bg-muted text-muted-foreground"
                )}
              >
                {right ? (
                  <Check className="size-3.5" strokeWidth={2.6} />
                ) : wrong ? (
                  <X className="size-3.5" strokeWidth={2.6} />
                ) : (
                  String.fromCharCode(65 + i)
                )}
              </span>
              <span className="min-w-0 flex-1">{o}</span>
            </button>
          )
        })}
      </div>
      <AnimatePresence initial={false}>
        {answered && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            transition={{ duration: 0.25, ease: EASE_STANDARD }}
            className="overflow-hidden"
          >
            <p className="text-sm">
              <span className="font-medium">
                {chosen === spec.answer ? "Correct. " : "Not quite. "}
              </span>
              <span className="text-muted-foreground">{spec.explain}</span>
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** The text a multi-select sends, and how it is recognised afterwards. */
function joinChoices(list: string[]) {
  return list.length < 2
    ? list.join("")
    : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`
}

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * A single choice sends itself as the person's next message; a multi-select
 * waits for Continue. After the reply exists the answer stays marked and the
 * buttons rest, so reloading never sends anything again.
 */
function Choices({ spec }: { spec: ChoicesSpec }) {
  const { reply, live } = useSmartUiScope()
  const [pending, setPending] = useState<string[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const answered =
    reply !== null
      ? spec.options.filter((o) =>
          spec.multi
            ? reply.toLowerCase().includes(o.toLowerCase())
            : same(reply, o)
        )
      : []
  const locked = reply !== null || pending !== null || !live
  const shown = pending ?? (reply !== null ? answered : picked)

  const send = async (choice: string[]) => {
    if (pending || !choice.length || isSubmitting()) return
    setPending(choice)
    const sent = await submitToChat(joinChoices(choice))
    if (!sent) {
      setPending(null)
      toast({ title: "That wasn't sent. Try again.", status: "error" })
    }
  }

  return (
    <div
      className="flex flex-col gap-2.5"
      role="group"
      aria-label={spec.question || spec.title || "Options"}
    >
      {(spec.question || spec.title) && (
        <p className="text-sm font-medium">{spec.question || spec.title}</p>
      )}
      <div className="flex flex-col gap-1">
        {spec.options.map((o, i) => {
          const on = shown.some((x) => same(x, o))
          return (
            <motion.button
              key={o}
              type="button"
              disabled={locked && !on}
              aria-pressed={on}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.22,
                ease: EASE_STANDARD,
                delay: i * 0.03,
              }}
              onClick={() => {
                if (locked) return
                if (spec.multi)
                  setPicked((all) =>
                    all.includes(o) ? all.filter((x) => x !== o) : [...all, o]
                  )
                else send([o])
              }}
              className={cn(
                "group/opt ease-standard focus-visible:ring-ring flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-[background-color,color,opacity,scale] duration-(--duration-hover) outline-none focus-visible:ring-[3px] active:scale-[0.99] active:duration-(--duration-press) max-sm:min-h-12 max-sm:text-[15px]",
                on
                  ? "bg-selected text-foreground"
                  : "bg-muted/40 hover:bg-accent text-foreground/90",
                locked && "cursor-default active:scale-100",
                locked && !on && "opacity-50"
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-4.5 shrink-0 place-items-center border transition-colors duration-(--duration-select)",
                  spec.multi ? "rounded-[5px]" : "rounded-full",
                  on
                    ? "bg-foreground border-foreground text-background"
                    : "border-foreground/25 group-hover/opt:border-foreground/40"
                )}
              >
                <AnimatePresence initial={false}>
                  {on &&
                    (pending && !spec.multi && reply === null ? (
                      <motion.span
                        key="spin"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                      >
                        <Loader2
                          className="size-3 animate-spin"
                          strokeWidth={3}
                        />
                      </motion.span>
                    ) : (
                      <motion.span
                        key="tick"
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.4, opacity: 0 }}
                        transition={{ duration: 0.16 }}
                      >
                        <Check className="size-3" strokeWidth={3} />
                      </motion.span>
                    ))}
                </AnimatePresence>
              </span>
              <span className="min-w-0 flex-1">{o}</span>
            </motion.button>
          )
        })}
      </div>
      {spec.multi && reply === null && (
        <div className="flex justify-end max-sm:pt-1">
          <button
            type="button"
            disabled={locked || picked.length === 0}
            onClick={() => send(picked)}
            className="bg-primary text-primary-foreground hover:bg-primary/90 ease-standard focus-visible:ring-ring inline-flex min-h-8 items-center justify-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-[background-color,opacity,scale] duration-(--duration-hover) outline-none focus-visible:ring-[3px] active:scale-[0.97] pointer-coarse:min-h-11 disabled:pointer-events-none disabled:opacity-40 max-sm:w-full max-sm:text-[15px]"
          >
            {pending ? (
              <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
            ) : null}
            Continue
            {!pending && <ArrowRight className="size-3.5" strokeWidth={2} />}
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * Suggested next messages under an answer. They send on click, show only
 * on the newest finished answer, and disappear once the conversation moves on.
 */
function Followups({ spec }: { spec: FollowupsSpec }) {
  const { reply, live, beforeFollowups } = useSmartUiScope()
  const [pending, setPending] = useState<string | null>(null)
  if (reply !== null || (!live && !pending)) return <>{beforeFollowups}</>
  const send = async (text: string) => {
    if (pending || isSubmitting()) return
    setPending(text)
    if (!(await submitToChat(text))) {
      setPending(null)
      toast({ title: "That wasn't sent. Try again.", status: "error" })
    }
  }
  return (
    <>
      {beforeFollowups}
      <ul
        className="not-prose my-3 flex flex-col max-sm:gap-1.5"
        aria-label="Suggested follow-ups"
      >
        {spec.options.map((o, i) => (
          <motion.li
            key={o}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: pending && pending !== o ? 0.4 : 1, y: 0 }}
            transition={{
              duration: 0.22,
              ease: EASE_STANDARD,
              delay: pending ? 0 : 0.05 + i * 0.04,
            }}
          >
            <button
              type="button"
              disabled={pending !== null}
              onClick={() => send(o)}
              className="group/fu text-muted-foreground hover:text-foreground hover:bg-accent ease-standard max-sm:bg-muted/40 max-sm:text-foreground/85 max-sm:active:bg-accent focus-visible:ring-ring -mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-[background-color,color] duration-(--duration-hover) outline-none focus-visible:ring-[3px] disabled:cursor-default max-sm:mx-0 max-sm:min-h-11 max-sm:w-full max-sm:rounded-xl max-sm:px-3 max-sm:text-[15px]"
            >
              {pending === o ? (
                <Loader2
                  className="size-3.5 shrink-0 animate-spin"
                  strokeWidth={2}
                />
              ) : (
                <CornerDownRight
                  className="size-3.5 shrink-0 transition-transform duration-(--duration-hover) group-hover/fu:translate-x-0.5"
                  strokeWidth={1.8}
                />
              )}
              <span className="min-w-0 flex-1">{o}</span>
            </button>
          </motion.li>
        ))}
      </ul>
    </>
  )
}

function Palette({ spec }: { spec: PaletteSpec }) {
  const { copied, copy } = useCopy()
  return (
    <div className="flex flex-col gap-3">
      {spec.title && <p className="text-sm font-medium">{spec.title}</p>}
      <div className="sm:hidden">
        <div className="border-border/60 flex h-20 overflow-hidden rounded-xl border">
          {spec.colors.map((c) => (
            <span
              key={c.hex}
              className="flex-1"
              style={{ background: c.hex }}
            />
          ))}
        </div>
        <ul className="divide-border/50 mt-1 flex flex-col divide-y">
          {spec.colors.map((c) => (
            <li key={c.hex}>
              <button
                type="button"
                onClick={() => copy(c.hex, c.hex)}
                aria-label={`Copy ${c.hex}`}
                className="active:bg-selected flex min-h-12 w-full items-center gap-3 rounded-lg px-1 text-left transition-colors"
              >
                <span
                  className="border-border/60 size-7 shrink-0 rounded-lg border"
                  style={{ background: c.hex }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {c.name || c.role || c.hex}
                  </span>
                  {c.name && c.role && (
                    <span className="text-muted-foreground block text-xs">
                      {c.role}
                    </span>
                  )}
                </span>
                <span className="text-muted-foreground font-mono text-xs uppercase">
                  {copied === c.hex ? "Copied" : c.hex}
                </span>
                {copied === c.hex ? (
                  <Check
                    className="text-foreground size-4 shrink-0"
                    strokeWidth={2}
                  />
                ) : (
                  <Copy
                    className="text-muted-foreground size-4 shrink-0"
                    strokeWidth={1.8}
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div
        className="grid grid-cols-2 gap-2 max-sm:hidden sm:grid-cols-[repeat(var(--n),minmax(0,1fr))]"
        style={
          { "--n": Math.min(5, spec.colors.length) } as React.CSSProperties
        }
      >
        {spec.colors.map((c) => (
          <button
            key={c.hex}
            type="button"
            onClick={() => copy(c.hex, c.hex)}
            className="group/swatch border-border/60 hover:border-border ease-standard focus-visible:ring-ring overflow-hidden rounded-xl border text-left transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
            aria-label={`Copy ${c.hex}`}
          >
            <span
              className="ease-standard block h-16 transition-transform duration-300 group-hover/swatch:scale-105"
              style={{ background: c.hex }}
            />
            <span className="flex flex-col px-2.5 py-1.5">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-xs font-medium">
                  {c.name || c.role || c.hex}
                </span>
                {c.name && c.role && (
                  <span className="text-muted-foreground truncate text-[10px]">
                    {c.role}
                  </span>
                )}
              </span>
              <span className="text-muted-foreground font-mono text-[11px] uppercase">
                {copied === c.hex ? "Copied" : c.hex}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

function DraftCanvasButton({
  spec,
  className,
}: {
  spec: DraftSpec
  className: string
}) {
  const { openCanvas } = useCanvas()
  return (
    <button
      type="button"
      className={className}
      onClick={() =>
        openCanvas({
          kind: "draft",
          title: spec.title || "Draft",
          subject: spec.subject,
          body: spec.body,
        })
      }
      aria-label="Open in Canvas"
    >
      <PanelRight className="size-3.5" strokeWidth={1.8} />
    </button>
  )
}

function Draft({ spec }: { spec: DraftSpec }) {
  const { copied, copy } = useCopy()
  const [editing, setEditing] = useState(false)
  const [body, setBody] = useState(spec.body)
  const full = spec.subject ? `Subject: ${spec.subject}\n\n${body}` : body
  const download = () => {
    const url = URL.createObjectURL(new Blob([full], { type: "text/plain" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `${
      (spec.title || spec.kind || "draft")
        .replace(/[^\w -]+/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .toLowerCase() || "draft"
    }.txt`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1500)
  }
  const action =
    "text-muted-foreground hover:text-foreground hover:bg-accent inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs transition-colors"
  // Phones: thumb-sized pills in one row under the draft.
  const barAction =
    "text-muted-foreground active:text-foreground inline-flex h-10 shrink-0 items-center gap-1.5 px-2.5 text-[13px] font-medium transition-colors"
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {spec.title || "Draft"}
          </p>
          {spec.kind && (
            <p className="text-muted-foreground text-xs capitalize">
              {spec.kind}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center max-sm:hidden">
          <button
            type="button"
            className={action}
            onClick={() => copy(full)}
            data-icon-motion={copied ? "none" : "copy"}
          >
            {copied ? (
              <SuccessCheck />
            ) : (
              <Copy className="size-3.5" strokeWidth={1.8} />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
          <button
            type="button"
            className={action}
            onClick={() => setEditing((e) => !e)}
          >
            <Pencil className="size-3.5" strokeWidth={1.8} />
            {editing ? "Done" : "Edit"}
          </button>
          <button
            type="button"
            className={action}
            onClick={download}
            aria-label="Download draft"
          >
            <Download className="size-3.5" strokeWidth={1.8} />
          </button>
          <DraftCanvasButton spec={spec} className={action} />
        </div>
      </div>
      {spec.subject && (
        <p className="text-sm">
          <span className="text-muted-foreground">Subject: </span>
          {spec.subject}
        </p>
      )}
      {editing ? (
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          aria-label="Edit draft"
          className="border-input bg-background focus-visible:ring-ring min-h-40 w-full resize-y rounded-xl border p-3 text-[15px] leading-relaxed outline-none focus-visible:ring-[3px]"
        />
      ) : (
        <p className="text-[15px] leading-relaxed whitespace-pre-wrap">
          {body}
        </p>
      )}
      <button
        type="button"
        onClick={() => composeInChat("Revise the draft above: ")}
        className="text-muted-foreground hover:text-foreground self-start text-xs transition-colors max-sm:hidden"
      >
        Ask for changes
      </button>
      <div className="border-border/50 flex flex-wrap gap-0.5 border-t pt-1.5 sm:hidden">
        <button
          type="button"
          className={cn(barAction, "text-foreground")}
          onClick={() => copy(full)}
        >
          {copied ? (
            <Check className="size-4" strokeWidth={2.2} />
          ) : (
            <Copy className="size-4" strokeWidth={1.8} />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
        <button
          type="button"
          className={barAction}
          onClick={() => setEditing((e) => !e)}
        >
          <Pencil className="size-4" strokeWidth={1.8} />
          {editing ? "Done" : "Edit"}
        </button>
        <button
          type="button"
          className={barAction}
          onClick={() => composeInChat("Revise the draft above: ")}
        >
          <CornerDownRight className="size-4" strokeWidth={1.8} />
          Ask for changes
        </button>
        <button
          type="button"
          className={barAction}
          onClick={download}
          aria-label="Download draft"
        >
          <Download className="size-4" strokeWidth={1.8} />
          Save
        </button>
      </div>
    </div>
  )
}

function Picks({ spec }: { spec: PicksSpec }) {
  const row = (item: PicksSpec["items"][number]) => (
    <>
      <BrandLogo name={item.name} url={item.url} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm leading-5 font-medium text-pretty">
              {item.name}
            </p>
            {item.subtitle && (
              <p className="text-muted-foreground mt-0.5 text-xs leading-4">
                {item.subtitle}
              </p>
            )}
          </div>
          {item.price && (
            <span className="text-foreground/90 shrink-0 pt-0.5 text-sm font-medium tabular-nums">
              {item.price}
            </span>
          )}
        </div>
        {item.description && (
          <p className="text-muted-foreground mt-1 line-clamp-3 text-[13px] leading-5">
            {item.description}
          </p>
        )}
      </div>
      {item.url && (
        <ArrowUpRight
          aria-hidden
          className="text-muted-foreground/70 group-hover/pick:text-foreground mt-1 size-4 shrink-0 transition-[color,transform] duration-(--duration-hover) group-hover/pick:translate-x-0.5 group-hover/pick:-translate-y-0.5"
          strokeWidth={1.8}
        />
      )}
    </>
  )
  return (
    <div className="flex flex-col gap-2.5">
      {spec.title && <p className="text-sm font-medium">{spec.title}</p>}
      <ul className="divide-border/50 flex flex-col divide-y">
        {spec.items.map((item, i) => {
          const rowClass =
            "group/pick -mx-2 flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors duration-(--duration-hover) first:pt-0 last:pb-0"
          const motionProps = {
            initial: { opacity: 0, y: 4 },
            animate: { opacity: 1, y: 0 },
            transition: {
              duration: 0.28,
              ease: EASE_STANDARD,
              delay: i * 0.035,
            },
          }
          return item.url ? (
            <motion.li key={item.name} {...motionProps}>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className={rowClass}
              >
                {row(item)}
              </a>
            </motion.li>
          ) : (
            <motion.li key={item.name} {...motionProps} className={rowClass}>
              {row(item)}
            </motion.li>
          )
        })}
      </ul>
    </div>
  )
}

/* ---------- Gallery (Image Preview) ---------- */

function Gallery({ spec }: { spec: GallerySpec }) {
  const [active, setActive] = useState<number | null>(null)
  const items = spec.items
  const count = items.length
  const closeRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLButtonElement | null>(null)

  // The lightbox announces itself as a modal dialog, so it has to behave
  // like one: focus lands inside on open, Tab stays inside, and focus
  // returns to the thumbnail that opened it on close.
  const wasOpenRef = useRef(false)
  useEffect(() => {
    if (active === null) {
      // Restore focus to the thumbnail that opened the lightbox, once.
      if (wasOpenRef.current) {
        wasOpenRef.current = false
        openerRef.current?.focus()
      }
      return
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true
      closeRef.current?.focus()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActive(null)
      else if (e.key === "ArrowRight")
        setActive((i) => (i === null ? null : (i + 1) % count))
      else if (e.key === "ArrowLeft")
        setActive((i) => (i === null ? null : (i - 1 + count) % count))
      else if (e.key === "Tab") {
        const root = dialogRef.current
        if (!root) return
        const focusable = Array.from(
          root.querySelectorAll<HTMLElement>(
            "button:not([disabled]), a[href], input:not([disabled])"
          )
        ).filter((el) => el.offsetParent !== null)
        if (!focusable.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [active, count])

  const cols =
    count === 1
      ? "grid-cols-1"
      : count === 2 || count === 4
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"

  const current = active !== null ? items[active] : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE_STANDARD }}
      className="not-prose my-4 flex flex-col gap-2.5"
    >
      {spec.title && <p className="text-sm font-medium">{spec.title}</p>}
      <div className={cn("grid gap-2.5", cols)}>
        {items.map((item, idx) => (
          <figure
            key={`${item.url}-${idx}`}
            className="group/img bg-muted/35 relative flex flex-col overflow-hidden rounded-xl"
          >
            <button
              type="button"
              onClick={(event) => {
                openerRef.current = event.currentTarget
                setActive(idx)
              }}
              className="focus-visible:ring-ring relative aspect-[16/10] w-full overflow-hidden text-left outline-none focus-visible:ring-2"
              aria-label={item.alt || item.caption || `Preview image ${idx + 1}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.url}
                alt={item.alt || item.caption || ""}
                loading="lazy"
                className="size-full object-cover transition-transform duration-300 ease-out group-hover/img:scale-[1.03]"
              />
              <span className="bg-background/75 text-foreground pointer-events-none absolute right-2 bottom-2 flex size-7 items-center justify-center rounded-lg opacity-0 backdrop-blur-sm transition-opacity duration-150 group-hover/img:opacity-100">
                <Maximize2 className="size-3.5" strokeWidth={1.8} />
              </span>
            </button>
            {(item.caption || item.source) && (
              <figcaption className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                {item.caption ? (
                  <span className="text-muted-foreground line-clamp-2">
                    {item.caption}
                  </span>
                ) : (
                  <span />
                )}
                {item.source && (
                  <a
                    href={item.source}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-muted-foreground hover:text-foreground inline-flex shrink-0 items-center gap-0.5 transition-colors"
                  >
                    Source
                    <ArrowUpRight className="size-3" strokeWidth={1.8} />
                  </a>
                )}
              </figcaption>
            )}
          </figure>
        ))}
      </div>

      <AnimatePresence>
        {current && active !== null && (
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setActive(null)}
            className="bg-background/85 fixed inset-0 z-(--z-dialog) flex items-center justify-center p-4 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label={current.alt || current.caption || "Image preview"}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[90vh] max-w-4xl flex-col items-center gap-3"
            >
              <button
                type="button"
                ref={closeRef}
                onClick={() => setActive(null)}
                aria-label="Close preview"
                className="bg-card/90 text-foreground hover:bg-card focus-visible:ring-ring absolute -top-2 -right-2 z-10 flex size-8 items-center justify-center rounded-full shadow-md backdrop-blur-sm transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:size-11"
              >
                <X className="size-4" strokeWidth={1.8} />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={current.url}
                alt={current.alt || current.caption || ""}
                loading="lazy"
                decoding="async"
                className="max-h-[78vh] w-auto max-w-full rounded-xl object-contain shadow-xl"
              />
              {(current.caption || current.source || count > 1) && (
                <div className="flex w-full items-center justify-between gap-4 px-1 text-xs">
                  <span className="text-muted-foreground truncate">
                    {current.caption}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    {current.source && (
                      <a
                        href={current.source}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 transition-colors"
                      >
                        Source
                        <ArrowUpRight className="size-3.5" strokeWidth={1.8} />
                      </a>
                    )}
                    {count > 1 && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setActive((active - 1 + count) % count)}
                          aria-label="Previous image"
                          className="bg-card/80 hover:bg-card text-foreground focus-visible:ring-ring flex size-7 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:size-11"
                        >
                          <ChevronLeft className="size-4" strokeWidth={1.8} />
                        </button>
                        <span className="text-muted-foreground px-1 tabular-nums">
                          {active + 1}/{count}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActive((active + 1) % count)}
                          aria-label="Next image"
                          className="bg-card/80 hover:bg-card text-foreground focus-visible:ring-ring flex size-7 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:size-11"
                        >
                          <ChevronRight className="size-4" strokeWidth={1.8} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/* ---------- Callout ---------- */

// Quiet notes: info and tips share the neutral card; only warnings and
// successes carry their semantic tint, and only as a faint wash and hairline.
const CALLOUT_TONES: Record<
  CalloutSpec["tone"],
  { Icon: typeof Info; box: string; icon: string }
> = {
  info: {
    Icon: Info,
    box: "border-border bg-card/70",
    icon: "text-muted-foreground",
  },
  tip: {
    Icon: Lightbulb,
    box: "border-border bg-card/70",
    icon: "text-foreground/70",
  },
  warning: {
    Icon: AlertTriangle,
    box: "border-warning/25 bg-warning/[0.06]",
    icon: "text-warning",
  },
  success: {
    Icon: CheckCircle2,
    box: "border-success/25 bg-success/[0.06]",
    icon: "text-success",
  },
}

function Callout({ spec }: { spec: CalloutSpec }) {
  const tone = CALLOUT_TONES[spec.tone]
  const Icon = tone.Icon
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: EASE_STANDARD }}
      className={cn(
        "not-prose my-4 flex items-start gap-3 rounded-xl border px-4 py-3.5",
        tone.box
      )}
    >
      <Icon
        className={cn("mt-[3px] size-4 shrink-0", tone.icon)}
        strokeWidth={1.75}
      />
      <div className="flex min-w-0 flex-col gap-1">
        {spec.title && (
          <p className="text-foreground text-sm leading-5 font-medium">
            {spec.title}
          </p>
        )}
        <p className="text-foreground/85 text-sm leading-6">{spec.body}</p>
        {spec.detail && (
          <p className="text-foreground/75 mt-1 font-mono text-[0.8125rem] leading-5">
            {spec.detail}
          </p>
        )}
      </div>
    </motion.div>
  )
}

/* ---------- Accordion ---------- */

function Accordion({ spec }: { spec: AccordionSpec }) {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <div className="flex flex-col gap-2">
      {spec.title && <p className="text-sm font-medium">{spec.title}</p>}
      <div className="divide-border/50 divide-y">
        {spec.items.map((item, idx) => {
          const isOpen = open === idx
          return (
            <div key={`${item.title}-${idx}`} className="py-1 first:pt-0 last:pb-0">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : idx)}
                aria-expanded={isOpen}
                className="focus-visible:ring-ring flex w-full items-center justify-between gap-3 rounded-lg py-2 text-left text-sm font-medium text-foreground outline-none transition-colors hover:text-foreground/80 focus-visible:ring-2"
              >
                <span className="min-w-0">{item.title}</span>
                <ChevronDown
                  className={cn(
                    "text-muted-foreground size-4 shrink-0 transition-transform duration-200",
                    isOpen && "rotate-180"
                  )}
                  strokeWidth={1.8}
                />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18, ease: EASE_STANDARD }}
                    className="overflow-hidden"
                  >
                    <p className="text-muted-foreground pb-2.5 text-sm leading-relaxed">
                      {item.detail}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function formatQuotePrice(price: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD",
      maximumFractionDigits: price < 1 ? 4 : 2,
    }).format(price)
  } catch {
    return `$${price.toFixed(2)}`
  }
}

function formatQuoteDate(asOf: string) {
  if (!asOf) return ""
  const d = new Date(asOf)
  if (Number.isNaN(d.getTime())) return asOf
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d)
}

function QuoteLogo({
  symbol,
  name,
  kind,
  logo,
}: {
  symbol: string
  name: string
  kind: "stock" | "crypto"
  logo?: string | null
}) {
  const cleanSymbol = symbol.trim().toUpperCase()
  const fallbackSrc =
    kind === "crypto"
      ? `https://assets.coincap.io/assets/icons/${encodeURIComponent(cleanSymbol.toLowerCase())}@2x.png`
      : `https://assets.parqet.com/logos/symbol/${encodeURIComponent(cleanSymbol)}?format=png`
  const candidates = [logo, fallbackSrc].filter(
    (value, idx, arr): value is string =>
      Boolean(value) && arr.indexOf(value) === idx
  )
  const [attempt, setAttempt] = useState(0)
  const src = candidates[attempt] ?? null

  const initials = (cleanSymbol || name)
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 3)
    .toUpperCase()

  return (
    <div className="bg-muted/70 border-border/60 flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name || cleanSymbol}
          className="size-full object-contain p-1"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setAttempt((prev) => prev + 1)}
        />
      ) : (
        <span className="text-foreground/80 font-mono text-[11px] font-semibold tracking-tight">
          {initials}
        </span>
      )}
    </div>
  )
}

function QuoteSparkline({
  points,
  up,
  currency,
  label,
}: {
  points: number[]
  up: boolean
  currency: string
  label?: string
}) {
  const gradientId = useId()
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  // A wide viewBox drawn at the card's full width: the height follows the
  // width, so the line always spans the card instead of shrinking to centre.
  const w = 640
  const h = 120
  const padY = 8
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1

  const coords = points.map((value, index) => {
    const x =
      points.length === 1 ? w / 2 : (index / (points.length - 1)) * (w - 4) + 2
    const y = h - padY - ((value - min) / span) * (h - padY * 2)
    return { x, y, value }
  })

  const linePath = coords
    .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ")
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${h} L${coords[0].x.toFixed(1)},${h} Z`
  const baselineY = coords[0].y
  const active =
    hoverIndex !== null && coords[hoverIndex]
      ? coords[hoverIndex]
      : coords[coords.length - 1]

  const handleMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    setHoverIndex(Math.round(ratio * (points.length - 1)))
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground font-medium">
          {label || "Recent trend"}
        </span>
        <span className="text-muted-foreground tabular-nums">
          {hoverIndex !== null
            ? formatQuotePrice(active.value, currency)
            : `${formatQuotePrice(min, currency)} – ${formatQuotePrice(max, currency)}`}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className={cn(
          "block h-auto w-full cursor-crosshair overflow-visible select-none",
          up ? "text-success" : "text-destructive"
        )}
        onMouseMove={handleMove}
        onMouseLeave={() => setHoverIndex(null)}
        role="img"
        aria-label={`Price chart${label ? ` (${label})` : ""}`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line
          x1={2}
          y1={baselineY}
          x2={w - 2}
          y2={baselineY}
          stroke="currentColor"
          strokeOpacity="0.2"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path
          d={linePath}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {hoverIndex !== null && (
          <line
            x1={active.x}
            y1={0}
            x2={active.x}
            y2={h}
            stroke="currentColor"
            strokeOpacity="0.25"
            strokeWidth="1"
          />
        )}
        <circle
          cx={active.x}
          cy={active.y}
          r={hoverIndex !== null ? 3.5 : 2.75}
          fill="currentColor"
        />
      </svg>
    </div>
  )
}

function Quote({ spec }: { spec: Extract<UiSpec, { type: "quote" }> }) {
  const hasChange = spec.change !== null || spec.changePct !== null
  const up = (spec.change ?? spec.changePct ?? 0) >= 0
  const dateLabel = formatQuoteDate(spec.asOf)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <QuoteLogo
            symbol={spec.symbol}
            name={spec.name}
            kind={spec.kind === "crypto" ? "crypto" : "stock"}
            logo={spec.logo}
          />
          <div className="min-w-0">
            <div className="text-foreground truncate text-[15px] leading-snug font-semibold tracking-tight">
              {spec.name}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 font-mono font-medium">
                {spec.symbol}
              </span>
              {spec.exchange && (
                <span className="text-muted-foreground font-medium">
                  {spec.exchange}
                </span>
              )}
            </div>
          </div>
        </div>
        {dateLabel && (
          <span className="text-muted-foreground shrink-0 pt-0.5 text-[11px] tabular-nums">
            {dateLabel}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-baseline gap-2.5">
        <span className="text-foreground text-2xl font-semibold tracking-tight tabular-nums">
          {formatQuotePrice(spec.price, spec.currency)}
        </span>
        {hasChange && (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
              up
                ? "bg-success/15 text-success"
                : "bg-destructive/15 text-destructive"
            )}
          >
            <span aria-hidden className="text-[10px]">
              {up ? "▲" : "▼"}
            </span>
            {spec.change !== null && (
              <span>
                {spec.change >= 0 ? "+" : ""}
                {spec.change.toFixed(2)}
              </span>
            )}
            {spec.changePct !== null && (
              <span>
                ({spec.changePct >= 0 ? "+" : ""}
                {spec.changePct.toFixed(2)}%)
              </span>
            )}
            {spec.changeLabel && (
              <span className="opacity-75">{spec.changeLabel}</span>
            )}
          </span>
        )}
      </div>

      {spec.spark.length >= 2 && (
        <QuoteSparkline
          points={spec.spark}
          up={up}
          currency={spec.currency}
          label={spec.sparkLabel}
        />
      )}

      {spec.stats.length > 0 && (
        <div className="border-border/50 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3 @md/smart-ui:grid-cols-4">
          {spec.stats.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <div className="text-muted-foreground truncate text-[10.5px] leading-tight">
                {label}
              </div>
              <div className="text-foreground mt-0.5 truncate text-[12.5px] leading-tight font-medium tabular-nums">
                {value}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const RENDER: {
  [K in UiSpec["type"]]: (spec: Extract<UiSpec, { type: K }>) => React.ReactNode
} = {
  chart: (s) => <Chart spec={s} />,
  calculator: (s) => <Calculator spec={s} />,
  steps: (s) => <Steps spec={s} />,
  flow: (s) => <Flow spec={s} />,
  stats: (s) => <Stats spec={s} />,
  compare: (s) => <Compare spec={s} />,
  timeline: (s) => <Timeline spec={s} />,
  quiz: (s) => <Quiz spec={s} />,
  choices: (s) => <Choices spec={s} />,
  palette: (s) => <Palette spec={s} />,
  draft: (s) => <Draft spec={s} />,
  picks: (s) => <Picks spec={s} />,
  followups: (s) => <Followups spec={s} />,
  gallery: (s) => <Gallery spec={s} />,
  callout: (s) => <Callout spec={s} />,
  accordion: (s) => <Accordion spec={s} />,
  quote: (s) => <Quote spec={s} />,
  items: (s) => <ItemCards spec={s} />,
  recipe: (s) => <Recipe spec={s} />,
  timer: (s) => <Timer spec={s} />,
  savings: (s) => <Savings spec={s} />,
  rank: (s) => <Rank spec={s} />,
  map: (s) => <Places spec={s} />,
  dashboard: (s) => <Dashboard spec={s} />,
}

// Pieces that sit in the text flow instead of on a card surface.
const BARE = new Set<UiSpec["type"]>(["followups", "gallery", "callout"])

// Rough heights while a piece streams, so the reply doesn't jump on mount.
const PLACEHOLDER: Partial<Record<UiSpec["type"], string>> = {
  chart: "h-64",
  calculator: "h-56",
  compare: "h-48",
  flow: "h-48",
  steps: "h-40",
  timeline: "h-40",
  draft: "h-48",
  picks: "h-40",
  gallery: "h-44",
  accordion: "h-40",
  callout: "h-24",
  palette: "h-32",
  quiz: "h-40",
  choices: "h-32",
  stats: "h-24",
  quote: "h-44",
  items: "h-72",
  recipe: "h-64",
  timer: "h-56",
  savings: "h-40",
  rank: "h-48",
  map: "h-48",
  dashboard: "h-72",
}
const LABEL: Partial<Record<UiSpec["type"], string>> = {
  chart: "Drawing the chart",
  calculator: "Setting up the calculator",
  compare: "Lining up the comparison",
  flow: "Laying out the steps",
  steps: "Writing the checklist",
  timeline: "Building the timeline",
  draft: "Writing the draft",
  picks: "Gathering picks",
  gallery: "Preparing image previews",
  accordion: "Organizing sections",
  callout: "Highlighting key note",
  palette: "Mixing colours",
  quote: "Checking the quote",
  items: "Finding pictures",
  recipe: "Writing the recipe",
  timer: "Setting the timer",
  savings: "Adding up the savings",
  rank: "Ranking the options",
  map: "Finding the places",
  dashboard: "Building the dashboard",
}

/** Readable text from an invalid piece, so the answer still says something. */
function fallbackLines(source: string): string[] {
  let data: unknown
  try {
    data = JSON.parse(source)
  } catch {
    return []
  }
  const out: string[] = []
  const walk = (v: unknown, depth: number) => {
    if (out.length >= 12 || depth > 4) return
    if (typeof v === "string") {
      const t = v.trim()
      if (t && t.length <= 300 && !/^(#|https?:|v\d|[a-z]+$)/i.test(t))
        out.push(t)
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, depth + 1))
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v))
        if (
          ![
            "type",
            "kind",
            "v",
            "id",
            "provenance",
            "formula",
            "url",
            "hex",
          ].includes(k)
        )
          walk(x, depth + 1)
  }
  walk(data, 0)
  return [...new Set(out)]
}

/**
 * One ```orlon-ui block. While it streams it holds a calm placeholder sized
 * for its type (the payload itself is never shown); once complete it
 * validates and renders natively. A piece that never validates becomes its
 * plain text, or nothing, so the rest of the reply stands on its own.
 */
export function OrlonUiBlock({
  source,
  complete,
}: {
  source: string
  complete: boolean
}) {
  const spec = useMemo(() => parseSpec(source), [source])
  if (spec) {
    const render = RENDER[spec.type] as (s: UiSpec) => React.ReactNode
    if (BARE.has(spec.type)) return <div className="not-prose">{render(spec)}</div>
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_STANDARD }}
        className={SURFACE}
      >
        {render(spec)}
      </motion.div>
    )
  }
  if (!complete) {
    const type = /"?type"?\s*:\s*"?(\w+)/.exec(source)?.[1] as
      | UiSpec["type"]
      | undefined
    if (type === "followups") return null
    return (
      <div
        aria-busy
        className={cn(
          SURFACE,
          "text-muted-foreground flex items-center justify-center gap-2 text-sm",
          (type && PLACEHOLDER[type]) || "h-28"
        )}
      >
        <Loader2 className="size-4 animate-spin" strokeWidth={2} />
        <span className="shimmer-text">
          {(type && LABEL[type]) || "Preparing"}
        </span>
      </div>
    )
  }
  const lines = fallbackLines(source)
  if (!lines.length) return null
  return (
    <div className="not-prose my-3 flex flex-col gap-1 text-[15px] leading-relaxed">
      {lines.map((l, i) => (
        <p key={i} className={i === 0 ? "font-medium" : undefined}>
          {l}
        </p>
      ))}
    </div>
  )
}
