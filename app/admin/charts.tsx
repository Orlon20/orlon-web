"use client"

import { cn } from "@/lib/utils"
import { useId, useState } from "react"

export type TrendPoint = {
  label: string
  current: number
  previous?: number
}

function xOf(index: number, count: number) {
  return count === 1 ? 50 : (index / (count - 1)) * 100
}

function yOf(value: number, max: number) {
  return 38 - (max ? (value / max) * 34 : 0)
}

function pathFor(values: number[], max: number) {
  return values
    .map((value, index) => {
      const x = xOf(index, values.length)
      const y = yOf(value, max)
      return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`
    })
    .join(" ")
}

export function TrendChart({
  data,
  label,
  format = (value) => value.toLocaleString(),
  height = 136,
  showPrevious = true,
}: {
  data: TrendPoint[]
  label: string
  format?: (value: number) => string
  height?: number
  showPrevious?: boolean
}) {
  const gradientId = useId()
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const values = data.flatMap((point) =>
    showPrevious && point.previous !== undefined
      ? [point.current, point.previous]
      : [point.current]
  )
  const max = Math.max(1, ...values)
  const current = data.map((point) => point.current)
  const previous = data.map((point) => point.previous ?? 0)
  const hasPrevious = showPrevious && previous.some((value) => value > 0)
  const last = data.at(-1)
  const active =
    hoverIndex !== null && data[hoverIndex] ? data[hoverIndex] : null
  const hasData = values.some((value) => value > 0)
  const currentPath = pathFor(current, max)
  const previousPath = pathFor(previous, max)
  const activeX = active && hoverIndex !== null ? xOf(hoverIndex, data.length) : null
  const activeY = active ? yOf(active.current, max) : null

  return (
    <div>
      <div
        className="relative select-none"
        style={{ height }}
        onMouseLeave={() => setHoverIndex(null)}
        onMouseMove={(event) => {
          if (!data.length) return
          const rect = event.currentTarget.getBoundingClientRect()
          if (rect.width <= 0) return
          const ratio = Math.min(
            1,
            Math.max(0, (event.clientX - rect.left) / rect.width)
          )
          const idx = Math.round(ratio * (data.length - 1))
          setHoverIndex(idx)
        }}
      >
        <svg
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label={label}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <title>{`${label}. Latest: ${format(last?.current ?? 0)}`}</title>
          {[4, 15.3, 26.6, 38].map((y) => (
            <line
              key={y}
              x1="0"
              x2="100"
              y1={y}
              y2={y}
              className={y === 38 ? "stroke-border" : "stroke-border/45"}
              strokeWidth="0.75"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {hasPrevious && (
            <path
              d={previousPath}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.1"
              strokeDasharray="2.5 2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-muted-foreground/45"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {hasData && data.length >= 2 && (
            <>
              <path
                d={`${currentPath} L100 38 L0 38 Z`}
                fill={`url(#${gradientId})`}
                className="text-foreground"
              />
              <path
                d={currentPath}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-foreground/85"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
          {hasData && data.length === 1 && (
            <circle
              cx={xOf(0, 1)}
              cy={yOf(data[0].current, max)}
              r="2.2"
              className="fill-foreground"
            />
          )}
          {activeX !== null && activeY !== null && (
            <>
              <line
                x1={activeX}
                x2={activeX}
                y1="2"
                y2="38"
                className="stroke-border"
                strokeWidth="1"
                strokeDasharray="2 2"
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={activeX}
                cy={activeY}
                r="2.4"
                className="fill-foreground stroke-card"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>
        {active && (
          <div className="bg-popover/95 border-border/70 pointer-events-none absolute top-1 right-1 flex items-center gap-2 rounded-lg border px-2 py-1 text-[11px] tabular-nums shadow-xs backdrop-blur-sm">
            <span className="text-muted-foreground">{active.label}</span>
            <span className="text-foreground font-medium">
              {format(active.current)}
            </span>
            {hasPrevious && active.previous !== undefined && (
              <span className="text-muted-foreground/80">
                prev {format(active.previous)}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="text-muted-foreground mt-2 flex items-center justify-between gap-2 text-xs tabular-nums">
        <span>{data[0]?.label}</span>
        <span className="flex items-center gap-3">
          {hasPrevious && (
            <span className="inline-flex items-center gap-1">
              <span className="border-muted-foreground/50 w-3 border-t border-dashed" />
              Previous
            </span>
          )}
          <span>{last?.label}</span>
        </span>
      </div>
    </div>
  )
}

export function MiniBars({
  data,
  className,
  label,
}: {
  data: Array<{ label: string; value: number }>
  className?: string
  label: string
}) {
  const max = Math.max(1, ...data.map((item) => item.value))
  return (
    <div
      className={cn("flex h-16 items-end gap-1", className)}
      role="img"
      aria-label={label}
    >
      {data.map((item) => (
        <div
          key={item.label}
          className="group/bar relative flex h-full min-w-0 flex-1 items-end"
          title={`${item.label}: ${item.value.toLocaleString()}`}
        >
          <div
            className="bg-foreground/65 group-hover/bar:bg-foreground w-full rounded-t-[2px] transition-colors duration-(--duration-hover)"
            style={{ height: `${Math.max(2, (item.value / max) * 100)}%` }}
          />
        </div>
      ))}
    </div>
  )
}

export function Sparkline({
  values,
  labels,
  label,
}: {
  values: number[]
  labels: string[]
  label: string
}) {
  const max = Math.max(1, ...values)
  const min = Math.min(...values)
  const spread = Math.max(1, max - min)
  const points = values
    .map((value, index) => {
      const x = values.length === 1 ? 50 : (index / (values.length - 1)) * 100
      const y = 36 - ((value - min) / spread) * 32
      return `${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(" ")

  return (
    <svg
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      className="h-24 w-full"
      role="img"
      aria-label={label}
    >
      <title>{`${label}: ${values.at(-1)?.toLocaleString() ?? 0}`}</title>
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-foreground/80"
        vectorEffect="non-scaling-stroke"
      />
      {values.map((value, index) => {
        const x = values.length === 1 ? 50 : (index / (values.length - 1)) * 100
        const y = 36 - ((value - min) / spread) * 32
        return (
          <circle
            key={`${labels[index]}-${index}`}
            cx={x}
            cy={y}
            r="0.8"
            className="fill-foreground/60"
          />
        )
      })}
    </svg>
  )
}
