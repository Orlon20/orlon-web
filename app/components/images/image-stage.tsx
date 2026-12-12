"use client"

import { cn } from "@/lib/utils"
import { ChevronLeft, ChevronRight } from "lucide-react"
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react"

export type StageImage = {
  key: string
  src: string
  title: string
  /** A smaller copy shown until the full picture arrives. */
  preview?: string
}

const MAX_SCALE = 5
const TAP_SCALE = 2.5
const GAP = 24
const SETTLE_MS = 260
const DOUBLE_TAP_MS = 260
const SETTLE = `transform ${SETTLE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`

type Point = { x: number; y: number }
type Mode = "idle" | "tap" | "swipe" | "dismiss" | "pan" | "pinch"

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

function reducedMotion() {
  return (
    document.documentElement.dataset.reduceMotion === "on" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
}

/**
 * The picture area of every image viewer. Swipe between pictures, pinch or
 * double-tap to zoom, drag to look around, and pull down to close. With a
 * mouse, click or scroll to zoom and use the arrows.
 *
 * Movement is written straight to the elements, so a drag never waits on React.
 * The distance pulled down is exposed as `--viewer-drag` (0 to 1) on the
 * nearest `[data-image-viewer]`, which fades its backdrop with it.
 */
export function ImageStage({
  images,
  index,
  onIndex,
  onDismiss,
  onTap,
  className,
}: {
  images: StageImage[]
  index: number
  onIndex: (index: number) => void
  onDismiss: () => void
  /** A single tap on a touch screen, used to show or hide the controls. */
  onTap?: () => void
  className?: string
}) {
  const stage = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const view = useRef({ x: 0, y: 0, scale: 1 })
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef({
    mode: "idle" as Mode,
    from: { x: 0, y: 0 },
    view: { x: 0, y: 0, scale: 1 },
    distance: 1,
    at: 0,
  })
  const lastTap = useRef({ at: 0, x: 0, y: 0 })
  const tapTimer = useRef<number | undefined>(undefined)
  const stepTimer = useRef<number | undefined>(undefined)
  const current = images[index]
  const hasPrev = index > 0
  const hasNext = index < images.length - 1

  const picture = () =>
    stage.current?.querySelector<HTMLElement>('[data-slide="0"] [data-zoom]') ?? null

  const paintView = useCallback((settle = false) => {
    const el = picture()
    if (!el) return
    const { x, y, scale } = view.current
    el.style.transition = settle && !reducedMotion() ? SETTLE : "none"
    el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`
    stage.current?.toggleAttribute("data-zoomed", scale > 1.01)
  }, [])

  const paintTrack = useCallback((x: number, y: number, settle = false) => {
    const el = track.current
    if (!el) return
    const height = stage.current?.clientHeight || 1
    const pulled = clamp(y / height, 0, 1)
    el.style.transition = settle && !reducedMotion() ? SETTLE : "none"
    el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${1 - pulled * 0.25})`
    stage.current
      ?.closest<HTMLElement>("[data-image-viewer]")
      ?.style.setProperty("--viewer-drag", String(clamp(pulled * 1.6, 0, 1)))
  }, [])

  /** Keeps a zoomed picture from being dragged out of sight. */
  const bound = useCallback((next: { x: number; y: number; scale: number }) => {
    const box = stage.current
    const img = picture()?.querySelector("img")
    if (!box || !img) return next
    const scale = clamp(next.scale, 1, MAX_SCALE)
    const roomX = Math.max(0, (img.offsetWidth * scale - box.clientWidth) / 2)
    const roomY = Math.max(0, (img.offsetHeight * scale - box.clientHeight) / 2)
    return {
      scale,
      x: clamp(next.x, -roomX, roomX),
      y: clamp(next.y, -roomY, roomY),
    }
  }, [])

  /** Scales around a point on screen, so what's under the finger stays put. */
  const zoomAround = useCallback(
    (point: Point, scale: number, from = view.current, origin = point) => {
      const box = stage.current!.getBoundingClientRect()
      const cx = box.left + box.width / 2
      const cy = box.top + box.height / 2
      const ratio = scale / from.scale
      return {
        scale,
        x: point.x - cx - (origin.x - cx - from.x) * ratio,
        y: point.y - cy - (origin.y - cy - from.y) * ratio,
      }
    },
    []
  )

  const toggleZoom = useCallback(
    (point: Point) => {
      view.current =
        view.current.scale > 1.01
          ? { x: 0, y: 0, scale: 1 }
          : bound(zoomAround(point, TAP_SCALE))
      paintView(true)
    },
    [bound, paintView, zoomAround]
  )

  const step = useCallback(
    (direction: 1 | -1) => {
      if (stepTimer.current !== undefined) return
      const next = index + direction
      if (next < 0 || next >= images.length) return paintTrack(0, 0, true)
      const width = (stage.current?.clientWidth ?? 0) + GAP
      paintTrack(-direction * width, 0, true)
      stepTimer.current = window.setTimeout(
        () => {
          stepTimer.current = undefined
          onIndex(next)
        },
        reducedMotion() ? 0 : SETTLE_MS - 20
      )
    },
    [images.length, index, onIndex, paintTrack]
  )

  // The new picture takes the middle slot exactly where the old one left it.
  useLayoutEffect(() => {
    view.current = { x: 0, y: 0, scale: 1 }
    stage.current
      ?.querySelectorAll<HTMLElement>("[data-zoom]")
      .forEach((el) => {
        el.style.transition = "none"
        el.style.transform = ""
      })
    stage.current?.removeAttribute("data-zoomed")
    paintTrack(0, 0)
  }, [current?.key, paintTrack])

  useEffect(
    () => () => {
      window.clearTimeout(tapTimer.current)
      window.clearTimeout(stepTimer.current)
    },
    []
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as Element | null
      if (target?.closest?.('[role="alertdialog"], [role="menu"], input, textarea')) return
      if (event.key === "ArrowRight") step(1)
      else if (event.key === "ArrowLeft") step(-1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [step])

  // React attaches wheel listeners as passive; zooming has to stop the scroll.
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const speed = event.ctrlKey ? 0.01 : 0.0022
      const scale = clamp(
        view.current.scale * Math.exp(-event.deltaY * speed),
        1,
        MAX_SCALE
      )
      view.current = bound(
        zoomAround({ x: event.clientX, y: event.clientY }, scale)
      )
      paintView()
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [bound, paintView, zoomAround])

  const begin = (mode: Mode) => {
    const points = [...pointers.current.values()]
    const [a, b] = points
    gesture.current = {
      mode,
      from: b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { ...a },
      view: { ...view.current },
      distance: b ? Math.hypot(a.x - b.x, a.y - b.y) || 1 : 1,
      at: performance.now(),
    }
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || stepTimer.current !== undefined) return
    if (pointers.current.size >= 2) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size === 2) {
      paintTrack(0, 0)
      begin("pinch")
    } else begin("tap")
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const g = gesture.current

    if (g.mode === "pinch") {
      const [a, b] = [...pointers.current.values()]
      if (!b) return
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const scale = clamp(
        (g.view.scale * Math.hypot(a.x - b.x, a.y - b.y)) / g.distance,
        0.75,
        MAX_SCALE * 1.15
      )
      view.current = zoomAround(middle, scale, g.view, g.from)
      paintView()
      return
    }

    const dx = event.clientX - g.from.x
    const dy = event.clientY - g.from.y
    if (g.mode === "tap") {
      if (Math.hypot(dx, dy) < 8) return
      if (view.current.scale > 1.01) g.mode = "pan"
      else if (Math.abs(dx) > Math.abs(dy)) g.mode = "swipe"
      else g.mode = dy > 0 ? "dismiss" : "idle"
    }
    if (g.mode === "pan") {
      view.current = bound({ ...g.view, x: g.view.x + dx, y: g.view.y + dy })
      paintView()
    } else if (g.mode === "swipe") {
      // Past the first or last picture the track resists instead of moving.
      const open = dx > 0 ? hasPrev : hasNext
      paintTrack(open ? dx : dx * 0.22, 0)
    } else if (g.mode === "dismiss") {
      paintTrack(dx * 0.4, Math.max(0, dy))
    }
  }

  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return
    const g = gesture.current
    const point = { x: event.clientX, y: event.clientY }
    const cancelled = event.type === "pointercancel"

    if (g.mode === "pinch") {
      view.current = bound(view.current)
      paintView(true)
      // The finger still down carries on as a drag.
      if (pointers.current.size === 1) {
        begin("pan")
        if (view.current.scale <= 1.01) gesture.current.mode = "idle"
      }
      return
    }

    const dx = point.x - g.from.x
    const dy = point.y - g.from.y
    const elapsed = Math.max(1, performance.now() - g.at)
    g.mode = g.mode === "tap" && cancelled ? "idle" : g.mode

    if (g.mode === "swipe") {
      const width = stage.current?.clientWidth ?? 1
      const flick = Math.abs(dx) / elapsed > 0.4 && Math.abs(dx) > 24
      if (!cancelled && (flick || Math.abs(dx) > width * 0.28)) step(dx < 0 ? 1 : -1)
      else paintTrack(0, 0, true)
    } else if (g.mode === "dismiss") {
      if (!cancelled && (dy > 110 || (dy > 30 && dy / elapsed > 0.5))) onDismiss()
      else paintTrack(0, 0, true)
    } else if (g.mode === "tap") {
      if (event.pointerType === "mouse") toggleZoom(point)
      else {
        const now = performance.now()
        const double =
          now - lastTap.current.at < DOUBLE_TAP_MS &&
          Math.hypot(point.x - lastTap.current.x, point.y - lastTap.current.y) < 40
        window.clearTimeout(tapTimer.current)
        if (double) {
          lastTap.current.at = 0
          toggleZoom(point)
        } else {
          lastTap.current = { at: now, ...point }
          tapTimer.current = window.setTimeout(() => onTap?.(), DOUBLE_TAP_MS)
        }
      }
    }
    g.mode = "idle"
  }

  if (!current) return null

  return (
    <div
      className={cn("group relative min-h-0 min-w-0 overflow-hidden select-none", className)}
    >
      <div
        ref={stage}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        className="absolute inset-0 cursor-zoom-in touch-none data-zoomed:cursor-grab data-zoomed:active:cursor-grabbing"
      >
        <div ref={track} className="absolute inset-0 will-change-transform">
          {[-1, 0, 1].map((offset) => {
            const image = images[index + offset]
            if (!image) return null
            return (
              <div
                key={image.key}
                data-slide={offset}
                aria-hidden={offset !== 0}
                className="absolute inset-0"
                style={{
                  transform: offset
                    ? `translateX(calc(${offset * 100}% + ${offset * GAP}px))`
                    : undefined,
                }}
              >
                <Slide image={image} />
              </div>
            )
          })}
        </div>
      </div>
      {images.length > 1 && (
        <>
          <StepButton direction={-1} disabled={!hasPrev} onStep={step} />
          <StepButton direction={1} disabled={!hasNext} onStep={step} />
        </>
      )}
    </div>
  )
}

/** Stays mounted at the ends so keyboard focus is never dropped. */
function StepButton({
  direction,
  disabled,
  onStep,
}: {
  direction: 1 | -1
  disabled: boolean
  onStep: (direction: 1 | -1) => void
}) {
  const Icon = direction === 1 ? ChevronRight : ChevronLeft
  return (
    <button
      type="button"
      aria-label={direction === 1 ? "Next image" : "Previous image"}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onClick={() => !disabled && onStep(direction)}
      className={cn(
        "absolute top-1/2 z-10 hidden size-11 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white ring-1 ring-white/10 outline-none focus-visible:ring-[3px] focus-visible:ring-white/70 md:grid",
        "ease-standard transition-[background-color,opacity,scale] duration-(--duration-hover) hover:bg-black/80 active:scale-95 group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100 md:opacity-0",
        direction === 1 ? "right-4" : "left-4",
        disabled && "pointer-events-none opacity-0"
      )}
    >
      <Icon aria-hidden className="size-5" strokeWidth={1.8} />
    </button>
  )
}

function Slide({ image }: { image: StageImage }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")
  const picture =
    "max-h-full max-w-full rounded-lg object-contain pointer-events-none"

  if (state === "failed") {
    return (
      <p role="status" className="grid size-full place-items-center px-6 text-center text-sm text-white/70">
        This picture couldn&apos;t load.
      </p>
    )
  }
  return (
    <div data-zoom className="relative grid size-full place-items-center will-change-transform">
      {state === "loading" &&
        (image.preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- small copy while the full one loads
          <img
            src={image.preview}
            alt=""
            draggable={false}
            className={cn(picture, "absolute size-full blur-md")}
          />
        ) : (
          <span
            aria-hidden
            className="absolute size-7 animate-spin rounded-full border-2 border-white/15 border-t-white/70 motion-reduce:animate-none"
          />
        ))}
      {/* eslint-disable-next-line @next/next/no-img-element -- private, proxied or inline picture */}
      <img
        src={image.src}
        alt={image.title}
        draggable={false}
        loading="lazy"
        decoding="async"
        ref={(img) => {
          if (img?.complete && img.naturalWidth > 0 && state === "loading") setState("ready")
        }}
        onLoad={() => setState("ready")}
        onError={() => setState("failed")}
        className={cn(
          picture,
          "ease-standard absolute inset-0 m-auto transition-opacity duration-200",
          state === "ready" ? "opacity-100" : "opacity-0"
        )}
      />
    </div>
  )
}
