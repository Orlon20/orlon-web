"use client"

import type { ChartSpec } from "@/lib/orlon-ui/schema"
import { cn } from "@/lib/utils"
import { motion, useReducedMotion } from "motion/react"
import { useLayoutEffect, useMemo, useRef, useState } from "react"

// Calm series colours that sit in Orlon's neutral UI in both themes: the
// first series is the ink colour itself, the rest are muted hues.
const COLORS = [
  "color-mix(in oklch, var(--foreground) 85%, transparent)",
  "oklch(0.66 0.07 240)",
  "oklch(0.7 0.07 168)",
  "oklch(0.75 0.08 78)",
  "oklch(0.66 0.09 18)",
]
const PROVENANCE = {
  user: "Your data",
  estimate: "Estimated data",
  example: "Illustrative data",
  sourced: "From the cited sources",
}

// The chart lays out at its real width (so text stays 10px on a phone)
// and falls back to this before it has been measured.
const DEFAULT_W = 560
const PAD = { top: 16, right: 16, bottom: 30, left: 44 }

function fmt(n: number, unit = "") {
  const abs = Math.abs(n)
  const text =
    abs >= 1e9
      ? `${+(n / 1e9).toFixed(1)}B`
      : abs >= 1e6
        ? `${+(n / 1e6).toFixed(1)}M`
        : abs >= 1e4
          ? `${+(n / 1e3).toFixed(1)}k`
          : Number.isInteger(n)
            ? n.toLocaleString()
            : (+n.toFixed(2)).toLocaleString()
  if (!unit) return text
  if (unit === "$" || unit === "€" || unit === "£") return `${unit}${text}`
  return /^(%|k|K|M|B|x|×)$/.test(unit) ? `${text}${unit}` : `${text} ${unit}`
}

/** "Nice" axis ticks so the grid reads as round numbers. */
function ticks(min: number, max: number, count = 4) {
  if (min === max) max = min + 1
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const out: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(10))
  return out
}

function CartesianChart({ spec }: { spec: ChartSpec }) {
  const reduce = useReducedMotion()
  const [hover, setHover] = useState<number | null>(null)
  const all = spec.series.flatMap((s) => s.values)
  const grid = ticks(Math.min(0, ...all), Math.max(...all))
  const lo = grid[0]
  const hi = grid[grid.length - 1]
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(DEFAULT_W)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setW(Math.max(260, Math.round(el.clientWidth)))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const H = W < 440 ? 180 : 210
  const iw = W - PAD.left - PAD.right
  const ih = H - PAD.top - PAD.bottom
  const n = spec.labels.length
  const bar = spec.kind === "bar"
  const x = (i: number) =>
    PAD.left +
    (bar ? (i + 0.5) * (iw / n) : n === 1 ? iw / 2 : (i * iw) / (n - 1))
  const y = (v: number) => PAD.top + ih - ((v - lo) / (hi - lo)) * ih
  const every = Math.ceil(n / (W < 440 ? 6 : 8))
  const first = spec.series[0].values
  const top = first.indexOf(Math.max(...first))
  const peak = `${spec.series.length > 1 ? `${spec.series[0].name} peaks` : "Highest"} at ${spec.labels[top]}: ${fmt(first[top], spec.unit)}`

  return (
    <div ref={box} className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label={`${spec.title || "Chart"}: ${spec.labels.map((l, i) => `${l} ${spec.series.map((s) => fmt(s.values[i], spec.unit)).join(", ")}`).join("; ")}`}
        onMouseLeave={() => setHover(null)}
      >
        {grid.map((g) => (
          <g key={g}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(g)}
              y2={y(g)}
              className="stroke-border"
              strokeWidth={1}
              strokeDasharray={g === 0 ? undefined : "3 4"}
            />
            <text
              x={PAD.left - 8}
              y={y(g)}
              dy="0.32em"
              textAnchor="end"
              className="fill-muted-foreground text-[10px]"
            >
              {fmt(g, spec.unit)}
            </text>
          </g>
        ))}
        {spec.labels.map((label, i) =>
          i % every === 0 ? (
            <text
              key={i}
              x={x(i)}
              y={H - 10}
              textAnchor="middle"
              className="fill-muted-foreground text-[10px]"
            >
              {label}
            </text>
          ) : null
        )}
        {spec.series.map((s, si) => {
          const color = COLORS[si % COLORS.length]
          if (bar) {
            const bw = Math.max(
              4,
              Math.min(44, (iw / n) * 0.58) / spec.series.length
            )
            return s.values.map((v, i) => (
              <motion.rect
                key={`${si}-${i}`}
                x={x(i) - (bw * spec.series.length) / 2 + bw * si}
                width={bw - (spec.series.length > 1 ? 2 : 0)}
                rx={Math.min(6, bw / 4)}
                fill={
                  spec.series.length > 1
                    ? color
                    : hover === i
                      ? "var(--foreground)"
                      : i === top
                        ? "color-mix(in oklch, var(--foreground) 80%, transparent)"
                        : "color-mix(in oklch, var(--foreground) 26%, transparent)"
                }
                initial={reduce ? false : { y: y(0), height: 0 }}
                animate={{
                  y: Math.min(y(v), y(0)),
                  height: Math.abs(y(v) - y(0)),
                }}
                transition={{
                  duration: 0.5,
                  delay: i * 0.03,
                  ease: [0.22, 1, 0.36, 1],
                }}
                opacity={
                  spec.series.length > 1 && hover !== null && hover !== i
                    ? 0.35
                    : 1
                }
                className="transition-[opacity,fill] duration-150"
              />
            ))
          }
          const points = s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")
          return (
            <g key={si}>
              {spec.kind === "area" && (
                <motion.polygon
                  points={`${x(0)},${y(lo < 0 ? 0 : lo)} ${points} ${x(n - 1)},${y(lo < 0 ? 0 : lo)}`}
                  fill={color}
                  initial={reduce ? false : { opacity: 0 }}
                  animate={{ opacity: 0.12 }}
                  transition={{ duration: 0.6 }}
                />
              )}
              {spec.kind !== "scatter" && (
                <motion.polyline
                  points={points}
                  fill="none"
                  stroke={color}
                  // The first series leads; the others are quieter so a goal
                  // or comparison line reads as context, not a second focus.
                  strokeWidth={si === 0 ? 2 : 1.5}
                  strokeDasharray={si === 0 ? undefined : "4 4"}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  initial={reduce ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                />
              )}
              {s.values.map((v, i) => (
                <circle
                  key={i}
                  cx={x(i)}
                  cy={y(v)}
                  r={
                    spec.kind === "scatter"
                      ? 4
                      : hover === i
                        ? 4
                        : si === 0 && i === n - 1
                          ? 3
                          : 0
                  }
                  fill={color}
                  className="transition-[r] duration-150"
                />
              ))}
            </g>
          )
        })}
        {hover !== null && !bar && (
          <line
            x1={x(hover)}
            x2={x(hover)}
            y1={PAD.top}
            y2={PAD.top + ih}
            className="stroke-foreground/25"
            strokeWidth={1}
          />
        )}
        {spec.labels.map((_, i) => (
          <rect
            key={i}
            x={x(i) - iw / n / 2}
            y={PAD.top}
            width={iw / n}
            height={ih}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onTouchStart={() => setHover(i)}
          />
        ))}
      </svg>
      <div
        className="text-muted-foreground h-5 text-xs tabular-nums"
        aria-live="polite"
      >
        {hover !== null ? (
          <span className="text-foreground">
            {spec.labels[hover]}:{" "}
            {spec.series
              .map(
                (s) =>
                  `${spec.series.length > 1 ? `${s.name} ` : ""}${fmt(s.values[hover], spec.unit)}`
              )
              .join(" · ")}
          </span>
        ) : (
          <span>{peak}</span>
        )}
      </div>
    </div>
  )
}

function RoundChart({ spec }: { spec: ChartSpec }) {
  const reduce = useReducedMotion()
  const [hover, setHover] = useState<number | null>(null)
  const values = spec.series[0].values
  const total = values.reduce((a, b) => a + b, 0) || 1
  const r = 70
  const c = 2 * Math.PI * r
  const arcs = useMemo(
    () =>
      values.reduce<{ length: number; offset: number }[]>((list, v) => {
        const prev = list[list.length - 1]
        const offset = prev ? prev.offset + prev.length : 0
        return [...list, { length: (v / total) * c, offset }]
      }, []),
    [values, total, c]
  )
  const donut = spec.kind === "donut"

  return (
    <div className="flex items-center gap-6 max-sm:gap-4">
      <svg
        viewBox="0 0 200 200"
        className="size-40 shrink-0 max-sm:size-28"
        role="img"
        aria-label={spec.labels
          .map((l, i) => `${l} ${fmt(values[i], spec.unit)}`)
          .join(", ")}
      >
        {arcs.map((a, i) => (
          <motion.circle
            key={i}
            cx={100}
            cy={100}
            r={donut ? r : r / 2}
            fill="none"
            stroke={COLORS[i % COLORS.length]}
            strokeWidth={donut ? 26 : r}
            strokeDasharray={`${Math.max(0.5, (donut ? a.length : a.length / 2) - 1.5)} ${donut ? c : c / 2}`}
            strokeDashoffset={-(donut ? a.offset : a.offset / 2)}
            transform="rotate(-90 100 100)"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: hover === null || hover === i ? 1 : 0.4 }}
            transition={{ duration: 0.4, delay: i * 0.05 }}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
        {donut && (
          <text
            x={100}
            y={100}
            textAnchor="middle"
            dy="0.35em"
            className="fill-foreground text-[15px] font-medium tabular-nums"
          >
            {hover !== null
              ? `${Math.round((values[hover] / total) * 100)}%`
              : fmt(total, spec.unit)}
          </text>
        )}
      </svg>
      <ul className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm max-sm:text-[13px]">
        {spec.labels.map((label, i) => (
          <li
            key={i}
            className={cn(
              "flex items-center gap-2 transition-opacity",
              hover !== null && hover !== i && "opacity-50"
            )}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: COLORS[i % COLORS.length] }}
            />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <span className="text-muted-foreground tabular-nums">
              {fmt(values[i], spec.unit)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Chart({ spec }: { spec: ChartSpec }) {
  const round = spec.kind === "pie" || spec.kind === "donut"
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          {spec.title && <p className="text-sm font-medium">{spec.title}</p>}
          <p className="text-muted-foreground text-xs">
            {PROVENANCE[spec.provenance]}
          </p>
        </div>
        {!round && spec.series.length > 1 && (
          <ul className="text-muted-foreground flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs" aria-label="Chart series">
            {spec.series.map((s, i) => (
              <li key={i} className="flex items-center gap-1.5">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: COLORS[i % COLORS.length] }}
                />
                {s.name}
              </li>
            ))}
          </ul>
        )}
      </div>
      {round ? <RoundChart spec={spec} /> : <CartesianChart spec={spec} />}
      {(spec.xLabel || spec.yLabel) && !round && (
        <p className="text-muted-foreground text-[11px]">
          {[
            spec.yLabel && `Vertical: ${spec.yLabel}`,
            spec.xLabel && `Horizontal: ${spec.xLabel}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
    </div>
  )
}
