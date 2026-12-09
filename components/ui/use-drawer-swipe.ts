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

// Easy to pull out: it engages after 6px, takes swipes up to 45 degrees off
// horizontal, opens past a quarter of its width, and a light flick is enough.
const OPEN_START_PX = 6
const OPEN_MAX_SLOPE = 1
const OPEN_RATIO = 0.25
const OPEN_FLING_PX_PER_MS = 0.3
const OPEN_SETTLE_MS = 240
// Only what needs the finger for itself. Code and tables that actually scroll
// sideways are caught by hasHorizontalScrollableParent; inline code in a
// sentence no longer blocks the swipe.
const NO_SWIPE =
  "input, textarea, select, [contenteditable='true'], canvas, [role='slider'], [role='dialog'], [data-no-swipe], [data-radix-popper-content-wrapper]"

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

    // A stand-in drawer: plain DOM that can follow the finger from the very
    // first frame, while React builds the real one (that build froze the
    // page for a third of a second, so the drawer lagged the finger). The
    // real drawer takes over at the stand-in's exact position once it exists.
    let ghost: { panel: HTMLElement; scrim: HTMLElement } | null = null
    const makeGhost = (width: number) => {
      const scrim = document.createElement("div")
      scrim.setAttribute("aria-hidden", "true")
      scrim.style.cssText =
        "position:fixed;inset:0;z-index:var(--z-overlay,40);background:rgb(0 0 0/0.5);opacity:0;pointer-events:none"
      const panel = document.createElement("div")
      panel.setAttribute("aria-hidden", "true")
      panel.style.cssText = [
        "position:fixed;top:0;bottom:0;left:0",
        `width:${width}px`,
        "z-index:var(--z-sheet,41)",
        "background:var(--sidebar)",
        "border-right:1px solid color-mix(in srgb,var(--border) 45%,transparent)",
        "border-radius:0 20px 20px 0",
        "box-shadow:var(--dialog-shadow)",
        `translate:${-width}px 0`,
        "pointer-events:none",
        "padding:calc(env(safe-area-inset-top) + 14px) 12px 0",
      ].join(";")
      // Quiet rows where the navigation and chats will appear.
      const rows = [60, 0, 72, 64, 0, 86, 70, 78, 58, 82, 66]
      panel.innerHTML = rows
        .map((w) =>
          w === 0
            ? '<div style="height:18px"></div>'
            : `<div style="height:14px;width:${w}%;margin:13px 8px;border-radius:7px;background:color-mix(in srgb,var(--foreground) 7%,transparent)"></div>`
        )
        .join("")
      document.body.append(scrim, panel)
      return { panel, scrim }
    }
    const dropGhost = () => {
      ghost?.panel.remove()
      ghost?.scrim.remove()
      ghost = null
    }

    const place = (dx: number) => {
      if (!g) return
      const real = drawerEl()
      if (real) g.width = real.offsetWidth || g.width
      g.offset = Math.min(0, Math.max(-g.width, dx - g.width))
      const progress = String(1 + g.offset / g.width)
      if (real) {
        real.style.transition = "none"
        real.style.translate = `${g.offset}px 0`
        const overlay = overlayEl()
        if (overlay) {
          overlay.style.transition = "none"
          overlay.style.opacity = progress
        }
        dropGhost()
        return
      }
      ghost ??= makeGhost(g.width)
      ghost.panel.style.translate = `${g.offset}px 0`
      ghost.scrim.style.opacity = progress
    }

    // Hand the settled drawer back to its own styles. Dropping the drag
    // flag re-enables the open slide-in, which the browser would replay (a
    // visible flicker), so when the drawer stays open its animations are
    // jumped straight to their end, in the same task, before a frame paints.
    // Nothing stays pinned, so a later close still animates normally.
    const clearInline = (settledOpen = false) => {
      const panel = drawerEl()
      const overlay = overlayEl()
      delete root.dataset.drawerDrag
      for (const node of [panel, overlay]) {
        if (!node) continue
        node.style.transition = ""
        node.style.translate = ""
        node.style.opacity = ""
        if (settledOpen) for (const animation of node.getAnimations()) animation.finish()
      }
    }

    const finish = (open: boolean) => {
      const duration = prefersReducedMotion() ? 0 : OPEN_SETTLE_MS
      const ease = open ? "cubic-bezier(0.2, 0, 0, 1)" : "cubic-bezier(0.4, 0, 1, 1)"
      const real = drawerEl()
      const overlay = overlayEl()
      const panel = real ?? ghost?.panel
      const scrim = real ? overlay : ghost?.scrim
      if (panel) {
        panel.style.transition = `translate ${duration}ms ${ease}`
        panel.style.translate = open ? "0px 0" : `${-(g?.width ?? 320)}px 0`
        if (!real) panel.style.translate = open ? "0px 0" : `${-panel.offsetWidth}px 0`
      }
      if (scrim) {
        scrim.style.transition = `opacity ${duration}ms ${ease}`
        scrim.style.opacity = open ? "1" : "0"
      }
      timer = window.setTimeout(() => {
        timer = null
        if (!open) {
          handlers.current.onClose()
          dropGhost()
          // Let the closed drawer unmount before animations come back.
          requestAnimationFrame(() => clearInline(false))
          return
        }
        // Open: hand over from the stand-in once the real drawer exists,
        // placed where the stand-in already is, so nothing jumps.
        const handOver = (tries: number) => {
          const ready = drawerEl()
          if (!ready && tries < 120) {
            requestAnimationFrame(() => handOver(tries + 1))
            return
          }
          if (ready) {
            ready.style.transition = "none"
            ready.style.translate = "0px 0"
            const o = overlayEl()
            if (o) {
              o.style.transition = "none"
              o.style.opacity = "1"
            }
          }
          dropGhost()
          requestAnimationFrame(() => clearInline(true))
        }
        handOver(0)
      }, duration + 20)
    }

    // Touch events, not pointer events: on a real phone the browser cancels
    // a pointer stream the moment it decides a finger might be scrolling,
    // which killed this gesture. Touch events keep coming, and once the swipe
    // is clearly sideways the page's own scroll is held off (non-passive
    // touchmove), so the drawer, not the conversation, follows the finger.
    let frame = 0
    let pendingDx = 0
    const schedule = (dx: number) => {
      pendingDx = dx
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        place(pendingDx)
      })
    }
    const samples: { x: number; t: number }[] = []
    const velocityOf = () => {
      // Speed over the last ~80ms, so a flick reads as the finger meant it.
      const last = samples[samples.length - 1]
      const first = samples.find((s) => last.t - s.t <= 80) ?? samples[0]
      const dt = last.t - first.t
      return dt > 0 ? (last.x - first.x) / dt : 0
    }

    const down = (e: TouchEvent) => {
      if (e.touches.length !== 1 || timer !== null) {
        g = null
        return
      }
      // An open drawer handles its own swipe-to-close.
      if (drawerEl() && !root.dataset.drawerDrag) return
      const target = e.target as HTMLElement | null
      if (
        target?.closest(NO_SWIPE) ||
        hasHorizontalScrollableParent(target) ||
        Boolean(window.getSelection()?.toString())
      )
        return
      const touch = e.touches[0]
      samples.length = 0
      samples.push({ x: touch.clientX, t: e.timeStamp })
      g = {
        id: touch.identifier,
        x: touch.clientX,
        y: touch.clientY,
        locked: false,
        lastX: touch.clientX,
        lastT: e.timeStamp,
        velocity: 0,
        offset: 0,
        // The real drawer's width (sidebar.tsx: min(84vw, 22rem), leaving
        // 3.25rem of page), so the stand-in and the drawer never differ.
        width: Math.min(window.innerWidth * 0.84, 352, window.innerWidth - 52),
        target,
      }
    }

    const move = (e: TouchEvent) => {
      if (!g) return
      const touch = Array.from(e.touches).find((t) => t.identifier === g!.id)
      if (!touch) return
      const dx = touch.clientX - g.x
      const dy = touch.clientY - g.y
      if (!g.locked) {
        if (Math.abs(dx) < OPEN_START_PX && Math.abs(dy) < OPEN_START_PX) return
        if (dx <= 0 || Math.abs(dy) > Math.abs(dx) * OPEN_MAX_SLOPE) {
          g = null
          return
        }
        g.locked = true
        g.offset = -g.width
        root.dataset.drawerDrag = "open"
        handlers.current.onOpen()
      }
      // The swipe is ours now: keep the page from scrolling under it.
      if (e.cancelable) e.preventDefault()
      samples.push({ x: touch.clientX, t: e.timeStamp })
      if (samples.length > 12) samples.shift()
      schedule(dx)
    }

    const up = (e: TouchEvent) => {
      if (!g) return
      const ended = Array.from(e.changedTouches).some((t) => t.identifier === g!.id)
      if (!ended) return
      const { locked, width } = g
      const velocity = samples.length > 1 ? velocityOf() : 0
      if (frame) {
        cancelAnimationFrame(frame)
        frame = 0
        place(pendingDx)
      }
      const offset = g.offset
      g = null
      if (!locked) return
      const progress = 1 + offset / width
      const open =
        e.type === "touchcancel"
          ? progress > 0.5
          : velocity < -OPEN_FLING_PX_PER_MS
            ? false
            : progress > OPEN_RATIO || velocity > OPEN_FLING_PX_PER_MS
      finish(open)
    }

    document.addEventListener("touchstart", down, { passive: true })
    document.addEventListener("touchmove", move, { passive: false })
    document.addEventListener("touchend", up, { passive: true })
    document.addEventListener("touchcancel", up, { passive: true })
    return () => {
      document.removeEventListener("touchstart", down)
      document.removeEventListener("touchmove", move)
      document.removeEventListener("touchend", up)
      document.removeEventListener("touchcancel", up)
      if (frame) cancelAnimationFrame(frame)
      if (timer !== null) window.clearTimeout(timer)
      dropGhost()
    }
  }, [enabled])
}
