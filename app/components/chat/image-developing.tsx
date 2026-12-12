"use client"

import { cn } from "@/lib/utils"
import { useReducedMotion } from "motion/react"
import { useEffect, useRef, useState } from "react"

/**
 * A picture that is still being made. Soft tonal shapes drift on the card and
 * the pixel grid refines in steps (32 → 16 → 8px), the way a progressive
 * image resolves, so the wait reads as the picture getting closer rather
 * than as a spinner. Neutral tones only: the finished image brings the color.
 */

// Seconds at which the grid steps down to the next finer cell size.
const LEVELS = [
  { at: 0, cell: 32 },
  { at: 6, cell: 16 },
  { at: 14, cell: 8 },
] as const
const FPS = 14
const CROSSFADE = 0.9

function levelAt(seconds: number) {
  let index = 0
  for (let i = 0; i < LEVELS.length; i++) if (seconds >= LEVELS[i].at) index = i
  return index
}

/** Low-frequency tone at a point: two drifting waves, 0..1. */
function tone(x: number, y: number, t: number) {
  const a = Math.sin(x * 2.1 + t * 0.32) * Math.cos(y * 1.7 - t * 0.26)
  const b = Math.sin((x + y) * 1.3 - t * 0.2 + 1.7)
  const c = Math.cos(x * 3.3 - y * 2.6 + t * 0.14)
  return 0.5 + 0.5 * (a * 0.55 + b * 0.3 + c * 0.15)
}

const tiles = new Map<number, HTMLCanvasElement>()

/**
 * One pixel per cell in a tiny offscreen canvas, then scaled up with
 * smoothing off: crisp, seamless blocks with no doubled edges.
 */
function paint(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cell: number,
  t: number,
  alpha: number,
  rgb: [number, number, number]
) {
  const cols = Math.ceil(width / cell)
  const rows = Math.ceil(height / cell)
  let tile = tiles.get(cell)
  if (!tile) {
    tile = document.createElement("canvas")
    tiles.set(cell, tile)
  }
  if (tile.width !== cols || tile.height !== rows) {
    tile.width = cols
    tile.height = rows
  }
  const tctx = tile.getContext("2d")
  if (!tctx) return
  const data = tctx.createImageData(cols, rows)
  const scale = 3 / Math.max(width, height)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const v = tone((col + 0.5) * cell * scale, (row + 0.5) * cell * scale, t)
      // Most cells stay quiet; the brighter few carry the forming shapes.
      const a = 0.02 + Math.pow(v, 1.8) * 0.2
      const i = (row * cols + col) * 4
      data.data[i] = rgb[0]
      data.data[i + 1] = rgb[1]
      data.data[i + 2] = rgb[2]
      data.data[i + 3] = Math.round(a * 255)
    }
  }
  tctx.putImageData(data, 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.globalAlpha = alpha
  ctx.drawImage(tile, 0, 0, cols * cell, rows * cell)
}

let probe: CanvasRenderingContext2D | null = null

/** Any CSS color (rgb, oklch, …) as RGB, resolved by the browser itself. */
function rgbOf(color: string): [number, number, number] {
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })
  if (!probe) return [128, 128, 128]
  probe.clearRect(0, 0, 1, 1)
  probe.fillStyle = color
  probe.fillRect(0, 0, 1, 1)
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

function useElapsed(running: boolean) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!running) return
    const start = performance.now()
    const id = window.setInterval(
      () => setSeconds(Math.floor((performance.now() - start) / 1000)),
      1000
    )
    return () => window.clearInterval(id)
  }, [running])
  return seconds
}

export function ImageDeveloping({
  className,
  showTimer = true,
}: {
  className?: string
  /** The elapsed counter; off where the wait is only the image downloading. */
  showTimer?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const reduce = useReducedMotion()
  const seconds = useElapsed(showTimer)

  useEffect(() => {
    const element = canvas.current
    const ctx = element?.getContext("2d")
    if (!element || !ctx) return

    let width = 0
    let height = 0
    const resize = () => {
      const rect = element.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      height = rect.height
      element.width = Math.round(width * dpr)
      element.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(element)

    const start = performance.now()
    const draw = (now: number) => {
      const t = (now - start) / 1000
      ctx.clearRect(0, 0, width, height)
      const rgb = rgbOf(getComputedStyle(element).color)
      const index = levelAt(t)
      const into = t - LEVELS[index].at
      const blend = index > 0 ? Math.min(1, into / CROSSFADE) : 1
      if (blend < 1) paint(ctx, width, height, LEVELS[index - 1].cell, t, 1 - blend, rgb)
      paint(ctx, width, height, LEVELS[index].cell, t, blend, rgb)
      ctx.globalAlpha = 1
    }

    if (reduce) {
      draw(start + 6_000)
      return () => observer.disconnect()
    }

    let frame = 0
    let last = 0
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      if (document.hidden || now - last < 1000 / FPS) return
      last = now
      draw(now)
    }
    frame = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [reduce])

  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0", className)}>
      <canvas ref={canvas} aria-hidden className="text-foreground size-full" />
      {showTimer && (
        <span className="bg-background/80 text-muted-foreground border-border/60 absolute right-3 bottom-3 rounded-md border px-1.5 py-0.5 font-mono text-[11px] leading-4 tabular-nums">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
      )}
    </div>
  )
}
