"use client"

import { cn } from "@/lib/utils"
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react"
import { useEffect, useId, useRef, useState } from "react"
import "./squish-switch.css"

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

const FLOW_SPRING = { stiffness: 320, damping: 40, mass: 0.6 }
const SWELL_SPRING = { stiffness: 520, damping: 34, mass: 0.6 }
const MAX_STRETCH = 0.4
const STRETCH_SPEED = 600
const TAP_SLOP = { fine: 4, coarse: 8 }

export type SquishSwitchProps = {
  checked?: boolean
  defaultChecked?: boolean
  onChange?: (checked: boolean) => void
  disabled?: boolean
  id?: string
  ariaLabel?: string
  ariaDescribedBy?: string
  className?: string
  width?: number
  height?: number
  radius?: number
  speed?: number
  stretch?: number
  trackColor?: string
  trackOnColor?: string
  thumbColor?: string
  thumbOnColor?: string
}

/**
 * A compact switch whose thumb stretches with speed and squashes against
 * either end. Drag it, flick it, or press it.
 */
export function SquishSwitch({
  checked,
  defaultChecked = false,
  onChange,
  disabled = false,
  id,
  ariaLabel,
  ariaDescribedBy,
  className,
  width = 36,
  height = 20,
  radius = 10,
  speed = 50,
  stretch = 36,
  trackColor = "var(--input)",
  trackOnColor = "var(--primary)",
  thumbColor = "var(--foreground)",
  thumbOnColor = "var(--primary-foreground)",
}: SquishSwitchProps) {
  const reduce = useReducedMotion()
  const inset = Math.max(3, Math.round(height * 0.11))
  const thumbSize = height - inset * 2
  const min = inset
  const max = width - inset - thumbSize
  const mid = (min + max) / 2
  const trackRadius = Math.min(radius, height / 2)
  const thumbRadius = Math.max(2, trackRadius - inset)

  const isControlled = checked !== undefined
  const [inner, setInner] = useState(defaultChecked)
  const on = isControlled ? checked : inner
  const [dragging, setDragging] = useState(false)
  const trackRef = useRef<HTMLSpanElement>(null)
  const grip = useRef<{
    id: number
    grab: number | null
    moved: boolean
    startX: number
    onAtPress: boolean
    slop: number
  } | null>(null)
  const onRef = useRef(on)
  onRef.current = on
  const skipClick = useRef(false)
  const autoId = useId()
  const buttonId = id ?? autoId

  const x = useMotionValue(on ? max : min)
  const flow = useSpring(useVelocity(x), FLOW_SPRING)
  const swell = useSpring(1, SWELL_SPRING)
  const gain = reduce ? 0 : clamp(stretch, 0, 100) / 100
  const stretchOf = (velocity: number) =>
    1 + Math.min(MAX_STRETCH, Math.abs(velocity) / STRETCH_SPEED) * gain
  const scaleX = useTransform(() => stretchOf(flow.get()) * swell.get())
  const scaleY = useTransform(() => swell.get() / stretchOf(flow.get()))

  const commit = (next: boolean) => {
    if (next === onRef.current) return
    onRef.current = next
    if (!isControlled) setInner(next)
    onChange?.(next)
  }

  useEffect(() => {
    if (dragging) return undefined
    const target = on ? max : min
    if (reduce) {
      x.jump(target)
      return undefined
    }
    const controls = animate(x, target, {
      type: "spring",
      stiffness: 170 - (50 - clamp(speed, 0, 100)) * 1.1,
      damping: 21.5,
      mass: 0.9,
      restDelta: 0.001,
      restSpeed: 0.01,
    })
    return () => controls.stop()
  }, [on, dragging, min, max, speed, reduce, x])

  const localX = (clientX: number) => {
    const el = trackRef.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const scale = rect.width / (el.offsetWidth || rect.width) || 1
    return (clientX - rect.left) / scale
  }

  const down = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || grip.current || event.button !== 0) return
    grip.current = {
      id: event.pointerId,
      grab: null,
      moved: false,
      startX: event.clientX,
      onAtPress: onRef.current,
      slop: event.pointerType === "touch" ? TAP_SLOP.coarse : TAP_SLOP.fine,
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {}
    setDragging(true)
  }

  const move = (event: React.PointerEvent<HTMLButtonElement>) => {
    const current = grip.current
    if (!current || current.id !== event.pointerId) return
    const xLocal = localX(event.clientX)
    if (current.grab === null) {
      current.grab = xLocal - x.get()
      return
    }
    if (
      !current.moved &&
      Math.abs(event.clientX - current.startX) > current.slop
    )
      current.moved = true
    if (!current.moved) return
    const next = clamp(xLocal - current.grab, min, max)
    x.set(next)
    commit(next > mid)
  }

  const up = (
    event: React.PointerEvent<HTMLButtonElement>,
    cancelled: boolean
  ) => {
    const current = grip.current
    if (!current || current.id !== event.pointerId) return
    grip.current = null
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {}
    if (cancelled) commit(current.onAtPress)
    else if (!current.moved) commit(!onRef.current)
    skipClick.current = true
    setTimeout(() => {
      skipClick.current = false
    }, 0)
    setDragging(false)
  }

  const click = () => {
    if (skipClick.current) {
      skipClick.current = false
      return
    }
    if (!disabled) commit(!onRef.current)
  }

  return (
    <button
      id={buttonId}
      type="button"
      role="switch"
      aria-checked={on}
      aria-disabled={disabled || undefined}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      disabled={disabled}
      className={cn("squish-switch", className)}
      data-on={on ? "" : undefined}
      data-held={dragging ? "" : undefined}
      style={
        {
          "--ss-w": `${width}px`,
          "--ss-h": `${height}px`,
          "--ss-inset": `${inset}px`,
          "--ss-thumb": `${thumbSize}px`,
          "--ss-r": `${trackRadius}px`,
          "--ss-thumb-r": `${thumbRadius}px`,
          "--ss-track": trackColor,
          "--ss-track-on": trackOnColor,
          "--ss-thumb-color": thumbColor,
          "--ss-thumb-on": thumbOnColor,
        } as React.CSSProperties
      }
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={(event) => up(event, false)}
      onPointerCancel={(event) => up(event, true)}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && !disabled) swell.set(1.035)
      }}
      onPointerLeave={() => swell.set(1)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && grip.current)
          up(
            {
              pointerId: grip.current.id,
              currentTarget: event.currentTarget,
            } as React.PointerEvent<HTMLButtonElement>,
            true
          )
      }}
      onClick={click}
    >
      <span ref={trackRef} className="squish-switch__track">
        <motion.span
          className="squish-switch__thumb"
          aria-hidden="true"
          style={{ x, scaleX, scaleY }}
        />
      </span>
    </button>
  )
}
