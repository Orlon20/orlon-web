"use client"

import * as React from "react"

// Finger-attached swipe-to-close for edge drawers.
//
// The drawer is moved with the individual CSS `translate` property rather than
// `transform`, so the Radix open/close keyframe animations (which use
// `transform`) keep running untouched. Inline `animation: none` is set only
// when the drawer is released into a close, which makes Radix unmount it at
// once because the position was already animated off screen.

const DRAG_START_PX = 8
const CLOSE_RATIO = 0.35
const FLING_PX_PER_MS = 0.5
const SETTLE_MS = 200

type Side = "left" | "right" | "top" | "bottom"

type Gesture = {
  pointerId: number
  startX: number
  startY: number
  base: number
  locked: boolean
  lastX: number
  lastT: number
  velocity: number
  width: number
  overlay: HTMLElement | null
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reduceMotion === "on")
  )
}

function currentOffset(el: HTMLElement): number {
  const value = window.getComputedStyle(el).translate
  if (!value || value === "none") return 0
  const parsed = parseFloat(value.split(" ")[0] ?? "0")
  return Number.isFinite(parsed) ? parsed : 0
}

export function useDrawerSwipe({
  side,
  enabled,
  onClose,
}: {
  side: Side
  enabled: boolean
  onClose: () => void
}) {
  const ref = React.useRef<HTMLDivElement | null>(null)
  const gesture = React.useRef<Gesture | null>(null)
  const closeTimer = React.useRef<number | null>(null)
  const suppressClick = React.useRef(false)
  const onCloseRef = React.useRef(onClose)

  React.useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // Only horizontal edge drawers are supported by the gesture.
  const sign = side === "left" ? -1 : side === "right" ? 1 : 0

  const clearTimer = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }

  const settle = React.useCallback(
    (el: HTMLDivElement, overlay: HTMLElement | null, close: boolean, width: number) => {
      const reduced = prefersReducedMotion()
      const duration = reduced ? 0 : SETTLE_MS
      const ease = close ? "cubic-bezier(0.4, 0, 1, 1)" : "cubic-bezier(0.2, 0, 0, 1)"
      el.style.transition = `translate ${duration}ms ${ease}`
      el.style.translate = close ? `${sign * width}px 0` : "0px 0"
      if (overlay) {
        overlay.style.transition = `opacity ${duration}ms ${ease}`
        overlay.style.opacity = close ? "0" : "1"
      }
      clearTimer()
      closeTimer.current = window.setTimeout(() => {
        closeTimer.current = null
        if (close) {
          // Keep the drawer parked off screen and skip Radix's exit keyframes:
          // the close has already been animated by the gesture.
          el.style.animation = "none"
          if (overlay) overlay.style.animation = "none"
          onCloseRef.current()
        } else {
          el.style.transition = ""
          el.style.translate = ""
          if (overlay) {
            overlay.style.transition = ""
            overlay.style.opacity = ""
          }
        }
      }, duration + 20)
    },
    [sign]
  )

  const onPointerDown = React.useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled || sign === 0) return
      if (e.pointerType !== "touch" || !e.isPrimary) return
      const target = e.target as HTMLElement | null
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return
      const el = ref.current
      if (!el) return

      // A touch during a settle interrupts it from wherever the drawer is now.
      const wasSettling = closeTimer.current !== null
      clearTimer()
      const base = currentOffset(el)
      if (wasSettling) {
        el.style.transition = "none"
        el.style.translate = `${base}px 0`
      }
      const overlay = document.querySelector<HTMLElement>(
        '[data-slot="sheet-overlay"][data-state="open"], [data-slot="sheet-overlay"][data-state="closed"]'
      )
      gesture.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        base,
        locked: false,
        lastX: e.clientX,
        lastT: e.timeStamp,
        velocity: 0,
        width: el.getBoundingClientRect().width,
        overlay,
      }
      suppressClick.current = false
    },
    [enabled, sign]
  )

  const onPointerMove = React.useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const g = gesture.current
      const el = ref.current
      if (!g || !el || e.pointerId !== g.pointerId) return
      const dx = e.clientX - g.startX
      const dy = e.clientY - g.startY

      if (!g.locked) {
        if (Math.abs(dx) < DRAG_START_PX && Math.abs(dy) < DRAG_START_PX) return
        // Vertical intent belongs to list scrolling; opening direction is ignored.
        if (Math.abs(dy) > Math.abs(dx) || dx * sign < 0) {
          gesture.current = null
          return
        }
        g.locked = true
        suppressClick.current = true
        el.style.transition = "none"
        if (g.overlay) g.overlay.style.transition = "none"
        try {
          el.setPointerCapture(e.pointerId)
        } catch {
          // Capture is a nicety; the drag still works without it.
        }
      }

      const dt = e.timeStamp - g.lastT
      if (dt > 0) g.velocity = (e.clientX - g.lastX) / dt
      g.lastX = e.clientX
      g.lastT = e.timeStamp

      // Offset in the closing direction, never past fully closed or past open.
      const raw = g.base + dx
      const clamped = sign < 0 ? Math.min(0, Math.max(raw, -g.width)) : Math.max(0, Math.min(raw, g.width))
      el.style.translate = `${clamped}px 0`
      if (g.overlay) {
        const progress = Math.min(1, Math.abs(clamped) / (g.width || 1))
        g.overlay.style.opacity = String(1 - progress)
      }
    },
    [sign]
  )

  const onPointerEnd = React.useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const g = gesture.current
      const el = ref.current
      if (!g || !el || e.pointerId !== g.pointerId) return
      gesture.current = null
      if (!g.locked) return

      const offset = Math.abs(currentOffset(el))
      const velocity = e.timeStamp - g.lastT < 100 ? g.velocity * sign : 0
      const towardClose = offset > DRAG_START_PX * 2 && velocity > FLING_PX_PER_MS
      const towardOpen = velocity < -FLING_PX_PER_MS
      const close = e.type !== "pointercancel" && (towardClose || (!towardOpen && offset > g.width * CLOSE_RATIO))
      settle(el, g.overlay, close, g.width)
    },
    [settle, sign]
  )

  // Swallow the click that a drag would otherwise produce on a row.
  const onClickCapture = React.useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (suppressClick.current) {
      suppressClick.current = false
      e.preventDefault()
      e.stopPropagation()
    }
  }, [])

  React.useEffect(() => clearTimer, [])

  return {
    ref,
    handlers: enabled
      ? {
          onPointerDown,
          onPointerMove,
          onPointerUp: onPointerEnd,
          onPointerCancel: onPointerEnd,
          onClickCapture,
        }
      : {},
  }
}

const EDGE_OPEN_PX = 56

// The edge and the navigation button both accept a rightward swipe. Their
// `touch-pan-y` leaves vertical scrolling to the browser.
export function useEdgeSwipeOpen({ onOpen }: { onOpen: () => void }) {
  const gesture = React.useRef<{
    pointerId: number
    startX: number
    startY: number
    locked: boolean
    lastX: number
    lastT: number
    velocity: number
  } | null>(null)
  const onOpenRef = React.useRef(onOpen)

  React.useEffect(() => {
    onOpenRef.current = onOpen
  }, [onOpen])

  const onPointerDown = React.useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "touch" || !e.isPrimary) return
    gesture.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      locked: false,
      lastX: e.clientX,
      lastT: e.timeStamp,
      velocity: 0,
    }
  }, [])

  const onPointerMove = React.useCallback((e: React.PointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g || e.pointerId !== g.pointerId) return
    const dx = e.clientX - g.startX
    const dy = e.clientY - g.startY
    if (!g.locked) {
      if (Math.abs(dx) < DRAG_START_PX && Math.abs(dy) < DRAG_START_PX) return
      // Only a clearly rightward, horizontal drag opens the drawer.
      if (Math.abs(dy) > Math.abs(dx) || dx < 0) {
        gesture.current = null
        return
      }
      g.locked = true
    }
    const dt = e.timeStamp - g.lastT
    if (dt > 0) g.velocity = (e.clientX - g.lastX) / dt
    g.lastX = e.clientX
    g.lastT = e.timeStamp
    if (dx > EDGE_OPEN_PX || (dx > DRAG_START_PX * 3 && g.velocity > FLING_PX_PER_MS)) {
      gesture.current = null
      onOpenRef.current()
    }
  }, [])

  const release = React.useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (gesture.current?.pointerId === e.pointerId) gesture.current = null
  }, [])

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: release,
    onPointerCancel: release,
  }
}
