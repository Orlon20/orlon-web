"use client"

import * as React from "react"

// Finger-attached swipe-to-close for edge drawers and bottom sheets.
//
// The drawer/sheet is moved with the CSS `translate` property rather than
// `transform`, so Radix open/close keyframe animations (which use `transform`)
// keep running untouched. Inline `animation: none` is set only when released
// into a close, letting Radix unmount smoothly from off-screen.

const DRAG_START_PX = 8
const CLOSE_RATIO_HORIZONTAL = 0.35
const CLOSE_RATIO_VERTICAL = 0.28
const FLING_PX_PER_MS = 0.45
const SETTLE_MS = 200

type Side = "left" | "right" | "top" | "bottom"

type Gesture = {
  pointerId: number
  startX: number
  startY: number
  base: number
  locked: boolean
  lastPos: number
  lastT: number
  velocity: number
  size: number
  overlay: HTMLElement | null
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reduceMotion === "on")
  )
}

function currentOffset(el: HTMLElement, axis: "x" | "y"): number {
  const value = window.getComputedStyle(el).translate
  if (!value || value === "none") return 0
  const parts = value.split(" ")
  const raw = axis === "x" ? parts[0] : (parts[1] ?? "0")
  const parsed = parseFloat(raw ?? "0")
  return Number.isFinite(parsed) ? parsed : 0
}

function hasScrolledVerticalParent(target: HTMLElement | null, boundary: HTMLElement): boolean {
  let node: HTMLElement | null = target
  while (node && node !== boundary) {
    if (node.scrollHeight > node.clientHeight + 2 && node.scrollTop > 2) {
      const overflowY = window.getComputedStyle(node).overflowY
      if (overflowY === "auto" || overflowY === "scroll") return true
    }
    node = node.parentElement
  }
  return false
}

function hasHorizontalScrollableParent(target: HTMLElement | null): boolean {
  let node: HTMLElement | null = target
  while (node && node !== document.body) {
    if (node.scrollWidth > node.clientWidth + 4) {
      const overflowX = window.getComputedStyle(node).overflowX
      if (overflowX === "auto" || overflowX === "scroll") return true
    }
    node = node.parentElement
  }
  return false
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

  const axis: "x" | "y" | null =
    side === "left" || side === "right" ? "x" : side === "bottom" ? "y" : null
  const sign = side === "left" ? -1 : side === "right" || side === "bottom" ? 1 : 0

  const clearTimer = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }

  const settle = React.useCallback(
    (el: HTMLDivElement, overlay: HTMLElement | null, close: boolean, size: number) => {
      const reduced = prefersReducedMotion()
      const duration = reduced ? 0 : SETTLE_MS
      const ease = close ? "cubic-bezier(0.4, 0, 1, 1)" : "cubic-bezier(0.2, 0, 0, 1)"
      el.style.transition = `translate ${duration}ms ${ease}`
      el.style.translate = close
        ? axis === "y"
          ? `0px ${sign * size}px`
          : `${sign * size}px 0`
        : "0px 0"
      if (overlay) {
        overlay.style.transition = `opacity ${duration}ms ${ease}`
        overlay.style.opacity = close ? "0" : "1"
      }
      clearTimer()
      closeTimer.current = window.setTimeout(() => {
        closeTimer.current = null
        if (close) {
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
    [axis, sign]
  )

  const onPointerDown = React.useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled || !axis || sign === 0) return
      if (e.pointerType !== "touch" || !e.isPrimary) return
      const target = e.target as HTMLElement | null
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return
      const el = ref.current
      if (!el) return
      if (axis === "y" && hasScrolledVerticalParent(target, el)) return

      const wasSettling = closeTimer.current !== null
      clearTimer()
      const base = currentOffset(el, axis)
      if (wasSettling) {
        el.style.transition = "none"
        el.style.translate = axis === "y" ? `0px ${base}px` : `${base}px 0`
      }
      const overlay = document.querySelector<HTMLElement>(
        '[data-slot="sheet-overlay"][data-state="open"], [data-slot="sheet-overlay"][data-state="closed"]'
      )
      const rect = el.getBoundingClientRect()
      gesture.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        base,
        locked: false,
        lastPos: axis === "y" ? e.clientY : e.clientX,
        lastT: e.timeStamp,
        velocity: 0,
        size: axis === "y" ? rect.height : rect.width,
        overlay,
      }
      suppressClick.current = false
    },
    [axis, enabled, sign]
  )

  const onPointerMove = React.useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const g = gesture.current
      const el = ref.current
      if (!g || !el || !axis || e.pointerId !== g.pointerId) return
      const dx = e.clientX - g.startX
      const dy = e.clientY - g.startY
      const primary = axis === "y" ? dy : dx
      const cross = axis === "y" ? dx : dy

      if (!g.locked) {
        if (Math.abs(primary) < DRAG_START_PX && Math.abs(cross) < DRAG_START_PX) return
        if (Math.abs(cross) > Math.abs(primary) || primary * sign < 0) {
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
          // Capture is optional; drag works without it.
        }
      }

      const pos = axis === "y" ? e.clientY : e.clientX
      const dt = e.timeStamp - g.lastT
      if (dt > 0) g.velocity = (pos - g.lastPos) / dt
      g.lastPos = pos
      g.lastT = e.timeStamp

      const raw = g.base + primary
      const clamped =
        sign < 0 ? Math.min(0, Math.max(raw, -g.size)) : Math.max(0, Math.min(raw, g.size))
      el.style.translate = axis === "y" ? `0px ${clamped}px` : `${clamped}px 0`
      if (g.overlay) {
        const progress = Math.min(1, Math.abs(clamped) / (g.size || 1))
        g.overlay.style.opacity = String(1 - progress)
      }
    },
    [axis, sign]
  )

  const onPointerEnd = React.useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const g = gesture.current
      const el = ref.current
      if (!g || !el || !axis || e.pointerId !== g.pointerId) return
      gesture.current = null
      if (!g.locked) return

      const offset = Math.abs(currentOffset(el, axis))
      const velocity = e.timeStamp - g.lastT < 100 ? g.velocity * sign : 0
      const ratio = axis === "y" ? CLOSE_RATIO_VERTICAL : CLOSE_RATIO_HORIZONTAL
      const towardClose = offset > DRAG_START_PX * 2 && velocity > FLING_PX_PER_MS
      const towardOpen = velocity < -FLING_PX_PER_MS
      const close =
        e.type !== "pointercancel" && (towardClose || (!towardOpen && offset > g.size * ratio))
      settle(el, g.overlay, close, g.size)
    },
    [axis, settle, sign]
  )

  const onClickCapture = React.useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (suppressClick.current) {
      suppressClick.current = false
      e.preventDefault()
      e.stopPropagation()
    }
  }, [])

  React.useEffect(() => clearTimer, [])

  const setRef = React.useCallback((node: HTMLDivElement | null) => {
    ref.current = node
  }, [])

  return {
    ref,
    setRef,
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

const EDGE_OPEN_PX = 52
const FULL_SURFACE_OPEN_PX = 68

// Accepts a rightward touch swipe to open the mobile sidebar drawer.
// In `fullSurface` mode, skips horizontal scroll containers, inputs, and text selection.
export function useEdgeSwipeOpen({
  onOpen,
  enabled = true,
  fullSurface = false,
}: {
  onOpen: () => void
  enabled?: boolean
  fullSurface?: boolean
}) {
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

  const onPointerDown = React.useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled || e.pointerType !== "touch" || !e.isPrimary) return
      if (fullSurface) {
        const target = e.target as HTMLElement | null
        if (
          target?.closest(
            "input, textarea, select, [contenteditable='true'], pre, code, table, [role='slider'], [data-no-swipe]"
          ) ||
          hasHorizontalScrollableParent(target) ||
          Boolean(window.getSelection()?.toString())
        ) {
          return
        }
      }
      gesture.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        locked: false,
        lastX: e.clientX,
        lastT: e.timeStamp,
        velocity: 0,
      }
    },
    [enabled, fullSurface]
  )

  const onPointerMove = React.useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const g = gesture.current
      if (!g || e.pointerId !== g.pointerId) return
      const dx = e.clientX - g.startX
      const dy = e.clientY - g.startY
      if (!g.locked) {
        if (Math.abs(dx) < DRAG_START_PX && Math.abs(dy) < DRAG_START_PX) return
        if (Math.abs(dy) > Math.abs(dx) * (fullSurface ? 0.55 : 0.9) || dx < 0) {
          gesture.current = null
          return
        }
        g.locked = true
      }
      const dt = e.timeStamp - g.lastT
      if (dt > 0) g.velocity = (e.clientX - g.lastX) / dt
      g.lastX = e.clientX
      g.lastT = e.timeStamp
      const threshold = fullSurface ? FULL_SURFACE_OPEN_PX : EDGE_OPEN_PX
      const flingThreshold = fullSurface ? 34 : DRAG_START_PX * 3
      if (dx > threshold || (dx > flingThreshold && g.velocity > FLING_PX_PER_MS)) {
        gesture.current = null
        onOpenRef.current()
      }
    },
    [fullSurface]
  )

  const release = React.useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (gesture.current?.pointerId === e.pointerId) gesture.current = null
  }, [])

  return enabled
    ? {
        onPointerDown,
        onPointerMove,
        onPointerUp: release,
        onPointerCancel: release,
      }
    : {}
}

// ---------------------------------------------------------------------------
// Follow-the-finger opening, from anywhere on the page (phones).
//
// A horizontal swipe to the right opens the left drawer the way native apps
// do: the drawer mounts with its open animation suppressed (see
// `html[data-drawer-drag]` in globals.css), then tracks the finger 1:1 while
// the backdrop fades in step. On release it settles open past a third of its
// width or on a flick, and slides back closed otherwise.

const OPEN_RATIO = 0.33
const OPEN_SETTLE_MS = 240
const NO_SWIPE =
  "input, textarea, select, [contenteditable='true'], pre, code, table, canvas, [role='slider'], [role='dialog'], [data-no-swipe], [data-radix-popper-content-wrapper]"

const drawerEl = () =>
  document.querySelector<HTMLElement>('[data-slot="sidebar"][data-mobile="true"]')
const overlayEl = () => document.querySelector<HTMLElement>('[data-slot="sheet-overlay"]')

export function useFollowSwipeOpen({
  enabled,
  onOpen,
  onClose,
}: {
  enabled: boolean
  onOpen: () => void
  onClose: () => void
}) {
  const handlers = React.useRef({ onOpen, onClose })
  React.useEffect(() => {
    handlers.current = { onOpen, onClose }
  }, [onOpen, onClose])

  React.useEffect(() => {
    if (!enabled) return
    const root = document.documentElement
    let g: {
      id: number
      x: number
      y: number
      locked: boolean
      lastX: number
      lastT: number
      velocity: number
      offset: number
      width: number
      target: HTMLElement | null
    } | null = null
    let timer: number | null = null

    const place = (dx: number) => {
      if (!g) return
      const el = drawerEl()
      if (!el) return
      g.width = el.offsetWidth || g.width
      g.offset = Math.min(0, Math.max(-g.width, dx - g.width))
      el.style.transition = "none"
      el.style.translate = `${g.offset}px 0`
      const overlay = overlayEl()
      if (overlay) {
        overlay.style.transition = "none"
        overlay.style.opacity = String(1 + g.offset / g.width)
      }
    }

    const finish = (open: boolean) => {
      const el = drawerEl()
      const overlay = overlayEl()
      const duration = prefersReducedMotion() ? 0 : OPEN_SETTLE_MS
      const ease = open ? "cubic-bezier(0.2, 0, 0, 1)" : "cubic-bezier(0.4, 0, 1, 1)"
      if (el) {
        el.style.transition = `translate ${duration}ms ${ease}`
        el.style.translate = open ? "0px 0" : "-100% 0"
      }
      if (overlay) {
        overlay.style.transition = `opacity ${duration}ms ${ease}`
        overlay.style.opacity = open ? "1" : "0"
      }
      timer = window.setTimeout(() => {
        timer = null
        if (!open) handlers.current.onClose()
        // Let the closed drawer unmount before animations come back.
        requestAnimationFrame(() => {
          delete root.dataset.drawerDrag
          for (const node of [drawerEl(), overlayEl()]) {
            if (!node) continue
            node.style.transition = ""
            node.style.translate = ""
            node.style.opacity = ""
          }
        })
      }, duration + 20)
    }

    const down = (e: PointerEvent) => {
      if (e.pointerType !== "touch" || !e.isPrimary || timer !== null) return
      // An open drawer handles its own swipe-to-close.
      if (drawerEl() && !root.dataset.drawerDrag) return
      const target = e.target as HTMLElement | null
      if (
        target?.closest(NO_SWIPE) ||
        hasHorizontalScrollableParent(target) ||
        Boolean(window.getSelection()?.toString())
      )
        return
      g = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        locked: false,
        lastX: e.clientX,
        lastT: e.timeStamp,
        velocity: 0,
        offset: 0,
        width: Math.min(window.innerWidth - 52, 320),
        target,
      }
    }

    const move = (e: PointerEvent) => {
      if (!g || e.pointerId !== g.id) return
      const dx = e.clientX - g.x
      const dy = e.clientY - g.y
      if (!g.locked) {
        if (Math.abs(dx) < DRAG_START_PX && Math.abs(dy) < DRAG_START_PX) return
        if (dx <= 0 || Math.abs(dy) > Math.abs(dx) * 0.6) {
          g = null
          return
        }
        g.locked = true
        g.offset = -g.width
        try {
          g.target?.setPointerCapture(e.pointerId)
        } catch {
          // Optional: the document listeners still see the moves.
        }
        root.dataset.drawerDrag = "open"
        handlers.current.onOpen()
      }
      const dt = e.timeStamp - g.lastT
      if (dt > 0) g.velocity = (e.clientX - g.lastX) / dt
      g.lastX = e.clientX
      g.lastT = e.timeStamp
      place(dx)
    }

    const up = (e: PointerEvent) => {
      if (!g || e.pointerId !== g.id) return
      const { locked, offset, width, velocity } = g
      g = null
      if (!locked) return
      const progress = 1 + offset / width
      const open =
        e.type !== "pointercancel" || progress > 0.5
          ? progress > OPEN_RATIO || velocity > FLING_PX_PER_MS
          : false
      finish(velocity < -FLING_PX_PER_MS ? false : open)
    }

    document.addEventListener("pointerdown", down, { passive: true })
    document.addEventListener("pointermove", move, { passive: true })
    document.addEventListener("pointerup", up, { passive: true })
    document.addEventListener("pointercancel", up, { passive: true })
    return () => {
      document.removeEventListener("pointerdown", down)
      document.removeEventListener("pointermove", move)
      document.removeEventListener("pointerup", up)
      document.removeEventListener("pointercancel", up)
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [enabled])
}
