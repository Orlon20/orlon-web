"use client"

import { useEffect, useRef } from "react"

const CELL = 18
const DOT = 2
// Pixels within this distance of the pointer light up, brightest at the centre.
const REACH = 150
// How much of a lit pixel's glow survives each frame, so the trail fades behind the pointer.
const DECAY = 0.9

/**
 * The hero's backdrop: a grid of the square pixels Oru is drawn with. Pixels near the pointer light up and fade
 * behind it; without a pointer (touch, or before the first move) a soft glow wanders on its own. It draws only while
 * something is changing and the hero is on screen, and stays a still grid when the visitor asks for less motion.
 */
export function PixelField({ onPointer }: { onPointer?: (x: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext("2d")
    const host = element?.parentElement
    if (!element || !context || !host) return

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    let columns = 0
    let rows = 0
    let glow = new Float32Array(0)
    let pointer: { x: number; y: number } | undefined
    let frame = 0
    let visible = true
    let started = performance.now()

    const resize = () => {
      const { width, height } = host.getBoundingClientRect()
      element.width = Math.round(width * ratio)
      element.height = Math.round(height * ratio)
      element.style.width = `${width}px`
      element.style.height = `${height}px`
      columns = Math.ceil(width / CELL) + 1
      rows = Math.ceil(height / CELL) + 1
      glow = new Float32Array(columns * rows)
      draw()
    }

    // Base dots fade out towards the edges and the bottom, so the grid sits behind the headline only.
    const base = (x: number, y: number, width: number, height: number) => {
      const dx = (x - width / 2) / (width * 0.6)
      const dy = (y - height * 0.3) / (height * 0.75)
      return Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy)) * 0.11
    }

    const draw = () => {
      const width = element.width / ratio
      const height = element.height / ratio
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, width, height)
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const x = column * CELL
          const y = row * CELL
          const lit = glow[row * columns + column] ?? 0
          const alpha = Math.min(0.9, base(x, y, width, height) + lit * 0.75)
          if (alpha < 0.01) continue
          context.fillStyle = `rgba(244, 244, 245, ${alpha})`
          const size = DOT + lit * 2
          context.fillRect(x - size / 2, y - size / 2, size, size)
        }
      }
    }

    const step = (now: number) => {
      frame = 0
      // With no pointer, a slow glow drifts across the upper half so the field still reads as alive.
      const source =
        pointer ??
        (() => {
          const t = (now - started) / 1000
          const width = element.width / ratio
          const height = element.height / ratio
          return { x: width / 2 + Math.sin(t * 0.35) * width * 0.3, y: height * 0.32 + Math.cos(t * 0.5) * height * 0.12 }
        })()

      let active = !pointer
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const index = row * columns + column
          const distance = Math.hypot(column * CELL - source.x, row * CELL - source.y)
          const target = distance < REACH ? (1 - distance / REACH) ** 2 : 0
          const next = Math.max(target, (glow[index] ?? 0) * DECAY)
          glow[index] = next < 0.01 ? 0 : next
          if (glow[index]) active = true
        }
      }
      draw()
      if (active && visible) frame = requestAnimationFrame(step)
    }

    const wake = () => {
      if (!still && visible && !frame) frame = requestAnimationFrame(step)
    }

    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return
      const bounds = host.getBoundingClientRect()
      pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
      onPointer?.(pointer.x / bounds.width)
      wake()
    }

    const leave = () => {
      pointer = undefined
      started = performance.now()
      wake()
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting
      if (visible) wake()
    })
    const sizes = new ResizeObserver(resize)

    observer.observe(host)
    sizes.observe(host)
    host.addEventListener("pointermove", move)
    host.addEventListener("pointerleave", leave)
    resize()
    wake()

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      sizes.disconnect()
      host.removeEventListener("pointermove", move)
      host.removeEventListener("pointerleave", leave)
    }
  }, [onPointer])

  return <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 -z-10" />
}
