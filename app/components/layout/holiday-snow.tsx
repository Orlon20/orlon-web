"use client"

import { useDevicePreference } from "@/lib/user-preference-store/device"
import { useReducedMotion } from "motion/react"
import { useTheme } from "next-themes"
import { useEffect, useRef, useSyncExternalStore } from "react"

type Flake = { x: number; y: number; r: number; speed: number; sway: number; phase: number; alpha: number }

const FPS = 30
const noop = () => () => {}

/**
 * Snowfall behind the workspace for the Christmas theme. Flakes are placed at
 * random with three depths: far ones small, dim and slow, near ones larger
 * and quicker, each drifting on its own gentle sway. Paused while the tab is
 * hidden; absent with reduced motion or theme motion turned off.
 */
export function HolidaySnow() {
  const { resolvedTheme } = useTheme()
  const hydrated = useSyncExternalStore(noop, () => true, () => false)
  const [themeMotion] = useDevicePreference("theme-motion")
  const reduce = useReducedMotion()
  const active = hydrated && resolvedTheme === "christmas" && themeMotion && !reduce
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!active) return
    const element = canvas.current
    const ctx = element?.getContext("2d")
    if (!element || !ctx) return

    let width = 0
    let height = 0
    let flakes: Flake[] = []
    const spawn = (y?: number): Flake => {
      const depth = Math.random()
      const r = 0.6 + depth * depth * 2.2
      return {
        x: Math.random() * width,
        y: y ?? Math.random() * height,
        r,
        speed: 14 + r * 16,
        sway: 6 + depth * 18,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.28 + depth * 0.55,
      }
    }
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = element.clientWidth
      height = element.clientHeight
      element.width = Math.round(width * dpr)
      element.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = Math.min(220, Math.round((width * height) / 8500))
      flakes = Array.from({ length: count }, () => spawn())
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(element)

    let frame = 0
    let last = performance.now()
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      if (document.hidden) {
        last = now
        return
      }
      const dt = (now - last) / 1000
      if (dt < 1 / FPS) return
      last = now
      const step = Math.min(dt, 0.1)
      const t = now / 1000
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = "#ffffff"
      for (const flake of flakes) {
        flake.y += flake.speed * step
        if (flake.y - flake.r > height) Object.assign(flake, spawn(-flake.r * 2))
        const x = flake.x + Math.sin(t * 0.6 + flake.phase) * flake.sway
        ctx.globalAlpha = flake.alpha
        ctx.beginPath()
        ctx.arc(x, flake.y, flake.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    frame = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [active])

  if (!active) return null
  return (
    <canvas
      ref={canvas}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-[-1] size-full"
    />
  )
}
