"use client"

import { cn } from "@/lib/utils"

export type TrendPoint = {
  label: string
  current: number
  previous?: number
}

function pathFor(values: number[], max: number) {
  const height = 36
  return values
    .map((value, index) => {
      const x = values.length === 1 ? 50 : (index / (values.length - 1)) * 100
      const y = 38 - (max ? (value / max) * height : 0)
      return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`
    })
    .join(" ")
}

export function TrendChart({
  data,
  label,
  format = (value) => value.toLocaleString(),
  height = 132,
  showPrevious = true,
}: {
  data: TrendPoint[]
  label: string
  format?: (value: number) => string
  height?: number
  showPrevious?: boolean
}) {
  const values = data.flatMap((point) =>
    showPrevious && point.previous !== undefined
      ? [point.current, point.previous]
      : [point.current]
  )
  const max = Math.max(1, ...values)
  const current = data.map((point) => point.current)
  const previous = data.map((point) => point.previous ?? 0)
  const last = data.at(-1)
  const hasData = values.some((value) => value > 0)
  const currentPath = pathFor(current, max)
  const previousPath = pathFor(previous, max)

  return (
    <div>
      <div className="relative" style={{ height }}>
        <svg
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label={label}
        >
          <title>{`${label}. Latest: ${format(last?.current ?? 0)}`}</title>
          {[2, 14, 26, 38].map((y) => (
            <line key={y} x1="0" x2="100" y1={y} y2={y}
              className={y === 38 ? "stroke-border" : "stroke-border/55"}
              strokeWidth="0.75" vectorEffect="non-scaling-stroke" />
          ))}
          {showPrevious && previous.some((value) => value > 0) && (
            <path
              d={previousPath}
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="2 2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-muted-foreground/45"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {hasData && (
            <>
              <path
                d={`${currentPath} L100 38 L0 38 Z`}
                fill="currentColor"
                className="text-foreground/6"
              />
              <path
                d={currentPath}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-foreground/80"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
          {data.map((point, index) => {
            const x = data.length === 1 ? 50 : (index / (data.length - 1)) * 100
            const y = 38 - (max ? (point.current / max) * 36 : 0)
            return (
              <circle
                key={`${point.label}-${index}`}
                cx={x}
                cy={y}
                r="0.7"
                className="fill-foreground/70"
                vectorEffect="non-scaling-stroke"
              >
                <title>{`${point.label}: ${format(point.current)}`}</title>
              </circle>
            )
          })}
        </svg>
      </div>
      <div className="text-muted-foreground mt-2 flex items-center justify-between gap-2 text-xs tabular-nums">
        <span>{data[0]?.label}</span>
        <span className="flex items-center gap-3">
          {showPrevious && previous.some((value) => value > 0) && (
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
