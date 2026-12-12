"use client"

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { Check } from "lucide-react"
import { useEffect, useRef, useState } from "react"

/**
 * Orlon's own colour picker: a saturation/brightness pad, a hue strip, a hex
 * field and swatches, in an app popover. Never the browser's system picker.
 * Dragging reports at most one colour per frame.
 */

type HSV = { h: number; s: number; v: number }

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n))

function hexToHsv(hex: string): HSV | null {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim())
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = [...h].map((c) => c + c).join("")
  const r = parseInt(h.slice(0, 2), 16) / 255
  const g = parseInt(h.slice(2, 4), 16) / 255
  const b = parseInt(h.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let hue = 0
  if (d) {
    if (max === r) hue = ((g - b) / d) % 6
    else if (max === g) hue = (b - r) / d + 2
    else hue = (r - g) / d + 4
  }
  return { h: (hue * 60 + 360) % 360, s: max ? d / max : 0, v: max }
}

function hsvToHex({ h, s, v }: HSV) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return (
    "#" +
    [f(5), f(3), f(1)]
      .map((x) =>
        Math.round(x * 255)
          .toString(16)
          .padStart(2, "0")
      )
      .join("")
  )
}

const PRESETS = [
  "#f5f5f4",
  "#a8a29e",
  "#57534e",
  "#1c1917",
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#0ea5e9",
  "#3b82f6",
  "#6366f1",
  "#a855f7",
  "#ec4899",
  "#8b5a2b",
]

/** Pointer drag over an element, reported as 0–1 coordinates. */
function dragHandler(onMove: (x: number, y: number) => void) {
  return (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const move = (ev: { clientX: number; clientY: number }) => {
      const box = el.getBoundingClientRect()
      onMove(
        clamp((ev.clientX - box.left) / box.width),
        clamp((ev.clientY - box.top) / box.height)
      )
    }
    move(e)
    const up = () => {
      el.removeEventListener("pointermove", move)
      el.removeEventListener("pointerup", up)
      el.removeEventListener("pointercancel", up)
    }
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerup", up)
    el.addEventListener("pointercancel", up)
  }
}

export function ColorPicker({
  value,
  onChange,
  suggestions = [],
  label = "Colour",
  className,
  compact = false,
  side,
  suggestionsLabel = "In this model",
}: {
  value: string
  onChange: (hex: string) => void
  /** Extra swatches, e.g. colours already used nearby. */
  suggestions?: string[]
  label?: string
  className?: string
  /** Swatch-only trigger, for toolbars. */
  compact?: boolean
  side?: "top" | "bottom" | "left" | "right"
  /** Heading over the extra swatches. */
  suggestionsLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const [hsv, setHsv] = useState<HSV>(
    () => hexToHsv(value) ?? { h: 0, s: 0, v: 0.5 }
  )
  const [draft, setDraft] = useState(value)
  const [lastValue, setLastValue] = useState(value)

  // Follow outside changes (another part picked, an AI edit) without
  // losing the hue the person was on when the colour is grey.
  if (value !== lastValue) {
    setLastValue(value)
    setDraft(value)
    const next = hexToHsv(value)
    if (next && hsvToHex(hsv).toLowerCase() !== value.toLowerCase())
      setHsv(next.s === 0 ? { ...next, h: hsv.h } : next)
  }

  // One report per frame while dragging.
  const pending = useRef<string | null>(null)
  const frame = useRef(0)
  const emit = (hex: string) => {
    pending.current = hex
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      if (pending.current) onChange(pending.current)
    })
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const set = (next: HSV) => {
    setHsv(next)
    const hex = hsvToHex(next)
    setDraft(hex)
    emit(hex)
  }
  const pick = (hex: string) => {
    const next = hexToHsv(hex)
    if (next) set(next.s === 0 ? { ...next, h: hsv.h } : next)
  }

  const onPadDown = (e: React.PointerEvent<HTMLDivElement>) =>
    dragHandler((x, y) => set({ ...hsv, s: x, v: 1 - y }))(e)
  const onHueDown = (e: React.PointerEvent<HTMLDivElement>) =>
    dragHandler((x) => set({ ...hsv, h: x * 359.9 }))(e)
  const current = hsvToHex(hsv)
  const extra = [...new Set(suggestions.map((s) => s.toLowerCase()))]
    .filter((s) => /^#[0-9a-f]{6}$/.test(s))
    .slice(0, 8)

  const swatch = (hex: string) => {
    const on = current.toLowerCase() === hex.toLowerCase()
    return (
      <button
        key={hex}
        type="button"
        onClick={() => pick(hex)}
        aria-label={hex}
        aria-pressed={on}
        className="ease-standard focus-visible:ring-ring relative grid size-6 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(127_127_127/0.25)] transition-transform duration-(--duration-hover) outline-none hover:scale-110 focus-visible:ring-[3px] active:scale-95 pointer-coarse:size-11"
        style={{ background: hex }}
      >
        {on && (
          <Check
            className="size-3 text-white mix-blend-difference"
            strokeWidth={3}
          />
        )}
      </button>
    )
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${label}: ${value}`}
          className={cn(
            "border-input hover:bg-accent data-[state=open]:bg-accent focus-visible:ring-ring ease-standard flex h-8 w-full items-center gap-2 rounded-md border px-2 text-left transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11",
            className
          )}
        >
          <span
            className="size-4 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(127_127_127/0.3)]"
            style={{ background: value }}
            aria-hidden
          />
          {!compact && <span className="text-xs uppercase tabular-nums">{value}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side={side}
        align={compact ? "center" : "start"}
        sideOffset={6}
        collisionPadding={12}
        className="w-[244px] rounded-2xl p-3"
      >
        <div className="flex flex-col gap-3">
          {/* Saturation (x) and brightness (y) for the current hue. */}
          <div
            onPointerDown={onPadDown}
            role="slider"
            tabIndex={0}
            aria-label="Saturation and brightness"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(hsv.s * 100)}
            aria-valuetext={current}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 0.1 : 0.02
              const k = {
                ArrowLeft: [-step, 0],
                ArrowRight: [step, 0],
                ArrowUp: [0, step],
                ArrowDown: [0, -step],
              }[e.key]
              if (!k) return
              e.preventDefault()
              set({ ...hsv, s: clamp(hsv.s + k[0]), v: clamp(hsv.v + k[1]) })
            }}
            className="focus-visible:ring-ring relative h-36 cursor-crosshair touch-none overflow-hidden rounded-xl outline-none focus-visible:ring-[3px]"
            style={{
              background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))`,
            }}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35),0_2px_6px_rgb(0_0_0/0.3)]"
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                background: current,
              }}
            />
          </div>

          {/* Hue. */}
          <div
            onPointerDown={onHueDown}
            role="slider"
            tabIndex={0}
            aria-label="Hue"
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={Math.round(hsv.h)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 15 : 3
              if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                e.preventDefault()
                set({ ...hsv, h: (hsv.h - step + 360) % 360 })
              }
              if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                e.preventDefault()
                set({ ...hsv, h: (hsv.h + step) % 360 })
              }
            }}
            className="focus-visible:ring-ring relative h-3 cursor-pointer touch-none rounded-full outline-none focus-visible:ring-[3px]"
            style={{
              background:
                "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
            }}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35),0_2px_6px_rgb(0_0_0/0.3)]"
              style={{
                left: `${(hsv.h / 360) * 100}%`,
                background: `hsl(${hsv.h} 100% 50%)`,
              }}
            />
          </div>

          {/* Hex. */}
          <label className="border-input focus-within:border-ring/60 flex h-8 items-center gap-2 rounded-lg border px-2 transition-colors">
            <span
              className="size-4 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(127_127_127/0.3)]"
              style={{ background: current }}
              aria-hidden
            />
            <span className="text-muted-foreground text-xs">Hex</span>
            <input
              value={draft}
              onChange={(e) => {
                const text = e.target.value.slice(0, 7)
                setDraft(text)
                const hex = text.startsWith("#") ? text : `#${text}`
                if (/^#[0-9a-f]{6}$/i.test(hex)) pick(hex)
              }}
              onBlur={() => setDraft(current)}
              spellCheck={false}
              aria-label="Hex colour"
              className="min-w-0 flex-1 bg-transparent text-right text-xs uppercase tabular-nums outline-none"
            />
          </label>

          {extra.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-muted-foreground text-[11px]">
                {suggestionsLabel}
              </span>
              <div className="flex flex-wrap gap-1.5">{extra.map(swatch)}</div>
            </div>
          )}
          <div className="grid grid-cols-8 gap-1.5">{PRESETS.map(swatch)}</div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
