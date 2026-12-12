"use client"

import { EASE_STANDARD } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { Check } from "lucide-react"
import {
  animate,
  motion,
  motionValue,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react"
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react"
import "./code-slots.css"

const WASH_IN = 0.3
const WASH_OUT = 0.2
const SINK_DELAY = 0.06
const SINK_STEP = 0.03
const CHECK_DELAY = 0.28
const CHECK_RISE = 8
const SINK_FADE = 0.6

type CodeStatus = "idle" | "error" | "success"

export type CodeSlotsProps = {
  length?: number
  value?: string
  defaultValue?: string
  onChange?: (code: string) => void
  onComplete?: (code: string) => void
  status?: CodeStatus
  mask?: boolean
  caret?: boolean
  disabled?: boolean
  autoFocus?: boolean
  accentColor?: string
  inkColor?: string
  slotColor?: string
  digitColor?: string
  dangerColor?: string
  slotSize?: number
  gap?: number
  radius?: number
  bounce?: number
  settle?: number
  rise?: number
  cascade?: number
  ariaLabel?: string
  /** Id for the real input, so a visible <Label htmlFor> can point at it. */
  inputId?: string
  /** Extra described-by target (e.g. an error message) appended to the
   * built-in digit-count announcement. */
  describedById?: string
  className?: string
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const digitsOf = (raw: unknown) => String(raw ?? "").replace(/\D/g, "")

const toSlots = (raw: string, n: number) => {
  const d = digitsOf(raw).slice(0, n)
  return Array.from({ length: n }, (_, i) => d[i] ?? "")
}

const firstEmptyOf = (slots: string[]) => {
  const i = slots.indexOf("")
  return i === -1 ? slots.length - 1 : i
}

const isFull = (slots: string[]) => slots.every(Boolean)

/**
 * Six (or more) one-time-code slots with a landing fill, paste/autofill,
 * keyboard navigation, and an error drain. The hidden input underneath is
 * the real field, so screen readers and iOS code suggestions keep working.
 */
export default function CodeSlots({
  length = 6,
  value,
  defaultValue = "",
  onChange,
  onComplete,
  status = "idle",
  mask = false,
  caret = true,
  disabled = false,
  autoFocus = false,
  accentColor = "color-mix(in oklab, var(--foreground) 14%, var(--background))",
  inkColor = "var(--foreground)",
  slotColor = "var(--muted)",
  digitColor = "var(--foreground)",
  dangerColor = "var(--destructive)",
  slotSize = 40,
  gap = 6,
  radius = 12,
  bounce = 0.2,
  settle = 0.3,
  rise = 8,
  cascade = 20,
  ariaLabel = "One-time code",
  inputId,
  describedById,
  className,
}: CodeSlotsProps) {
  const uid = useId()
  const reduce = useReducedMotion()
  const inputRef = useRef<HTMLInputElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const [slots, setSlots] = useState(() =>
    toSlots(value ?? defaultValue, length)
  )
  const [active, setActive] = useState(() => firstEmptyOf(slots))
  const [focused, setFocused] = useState(false)
  const [veiled, setVeiled] = useState(status === "success")
  const activeMv = useMotionValue(active)
  const openMv = useMotionValue(status === "success" ? 1 : 0)
  const checkMv = useMotionValue(status === "success" ? 1 : 0)
  const glide = useRef<Set<number>>(new Set())
  const target = useRef<number[]>([])
  const draining = useRef(false)
  const drainTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const statusRef = useRef<CodeStatus>(status)
  const emitted = useRef(digitsOf(value ?? defaultValue).slice(0, length))
  const slotsRef = useRef(slots)
  slotsRef.current = slots
  const live = useRef({ settle, bounce, cascade, reduce: Boolean(reduce) })
  live.current = {
    settle,
    bounce,
    cascade,
    reduce: Boolean(reduce),
  }

  const springs = useMemo(
    () => ({
      mvs: Array.from({ length }, (_, i) =>
        motionValue(slotsRef.current[i] ? 1 : 0)
      ),
      drops: Array.from({ length }, () =>
        motionValue(statusRef.current === "success" ? 1 : 0)
      ),
    }),
    [length]
  )

  const { mvs, drops } = springs
  const pitch = slotSize + gap
  const height = Math.round(slotSize * 1.18)
  const washRadius = Math.min(radius, slotSize / 2)

  const drive = useCallback(
    (i: number, to: number, delayMs = 0) => {
      const mv = mvs[i]
      if (!mv) return
      target.current[i] = to
      const current = live.current
      if (current.reduce) {
        mv.jump(to)
        return
      }
      animate(mv, to, {
        type: "spring",
        duration: current.settle,
        bounce: current.bounce,
        delay: delayMs / 1000,
      })
    },
    [mvs]
  )

  const land = useCallback(
    (i: number, delayMs = 0) => {
      if (mvs[i].get() > 0) mvs[i].jump(0)
      drive(i, 1, delayMs)
    },
    [mvs, drive]
  )

  const moveActive = useCallback(
    (next: number, crossed: number[]) => {
      crossed.forEach((j) => glide.current.add(j))
      activeMv.jump(next)
      setActive(next)
    },
    [activeMv]
  )

  const jumpActive = useCallback(
    (next: number) => {
      glide.current.clear()
      activeMv.jump(next)
      setActive(next)
    },
    [activeMv]
  )

  const caretX = useTransform(() => {
    const a = activeMv.get()
    let x = a * pitch
    for (let j = 0; j < mvs.length; j++) {
      const h = clamp01(mvs[j].get())
      if (!glide.current.has(j)) continue
      const to = target.current[j]
      if (to === undefined || h === clamp01(to)) {
        glide.current.delete(j)
        continue
      }
      x += j < a ? -(1 - h) * pitch : h * pitch
    }
    return Math.min(Math.max(x, 0), (mvs.length - 1) * pitch)
  })
  const caretTransform = useTransform(caretX, (x) => `translateX(${x}px)`)
  const washClip = useTransform(
    openMv,
    (o) => `inset(0 ${(1 - clamp01(o)) * 50}% round ${washRadius}px)`
  )
  const checkTransform = useTransform(
    checkMv,
    (c) =>
      `translateY(${(1 - c) * CHECK_RISE}px) scale(${0.85 + 0.15 * Math.max(c, 0)})`
  )
  const checkOpacity = useTransform(checkMv, clamp01)

  const commit = useCallback(
    (next: string[]) => {
      const prev = slotsRef.current
      slotsRef.current = next
      setSlots(next)
      const code = next.join("")
      emitted.current = code
      onChange?.(code)
      if (!isFull(prev) && isFull(next)) onComplete?.(code)
    },
    [onChange, onComplete]
  )

  const insert = (raw: string, from = active) => {
    const digits = digitsOf(raw)
    if (!digits) return
    const next = [...slotsRef.current]
    const crossed: number[] = []
    const step = reduce ? 0 : cascade
    let i = from
    for (const ch of digits) {
      if (i >= length) break
      next[i] = ch
      land(i, (i - from) * step)
      crossed.push(i)
      i += 1
    }
    if (!crossed.length) return
    commit(next)
    moveActive(Math.min(i, length - 1), crossed)
  }

  const clearSlot = (i: number, stepBack = false) => {
    if (!slotsRef.current[i]) {
      if (stepBack) jumpActive(i)
      return
    }
    const next = [...slotsRef.current]
    next[i] = ""
    drive(i, 0)
    commit(next)
    if (stepBack) moveActive(i, [i])
  }

  const busy = disabled || draining.current || status === "success"

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (busy || event.metaKey || event.ctrlKey || event.altKey) return
    const key = event.key
    if (/^[0-9]$/.test(key)) {
      event.preventDefault()
      insert(key)
    } else if (key === "Backspace") {
      event.preventDefault()
      if (slots[active]) clearSlot(active)
      else if (active > 0) clearSlot(active - 1, true)
    } else if (key === "Delete") {
      event.preventDefault()
      clearSlot(active)
    } else if (key === "ArrowLeft") {
      event.preventDefault()
      jumpActive(Math.max(active - 1, 0))
    } else if (key === "ArrowRight") {
      event.preventDefault()
      jumpActive(Math.min(active + 1, length - 1))
    } else if (key === "Home") {
      event.preventDefault()
      jumpActive(0)
    } else if (key === "End") {
      event.preventDefault()
      jumpActive(length - 1)
    }
  }

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    if (busy) return
    event.preventDefault()
    insert(event.clipboardData.getData("text"))
  }

  const onInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (busy) return
    const digits = digitsOf(event.target.value)
    if (!digits) return
    insert(digits, digits.length === 1 ? active : 0)
  }

  const onRowMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (disabled) return
    event.preventDefault()
    const row = rowRef.current
    if (row && !draining.current && status !== "success") {
      const rect = row.getBoundingClientRect()
      const zoom = rect.width / (row.offsetWidth || rect.width) || 1
      const i = Math.floor((event.clientX - rect.left) / zoom / pitch)
      jumpActive(Math.max(0, Math.min(i, firstEmptyOf(slotsRef.current))))
    }
    inputRef.current?.focus()
  }

  useEffect(() => {
    glide.current.clear()
    target.current = []
    const next = Array.from({ length }, (_, i) => slotsRef.current[i] ?? "")
    slotsRef.current = next
    setSlots(next)
    jumpActive(firstEmptyOf(next))
    const code = next.join("")
    if (code !== emitted.current) {
      emitted.current = code
      onChange?.(code)
    }
  }, [length, jumpActive, onChange])

  useEffect(() => {
    if (value === undefined) return
    const clean = digitsOf(value).slice(0, length)
    if (clean === emitted.current) return
    emitted.current = clean
    const prev = slotsRef.current
    const next = toSlots(clean, length)
    const hidden = statusRef.current === "success"
    const landing: number[] = []
    const leaving: number[] = []
    next.forEach((ch, i) => {
      if (ch === prev[i]) return
      ;(ch ? landing : leaving).push(i)
    })
    const step = live.current.reduce || hidden ? 0 : live.current.cascade
    landing.forEach((i, k) => land(i, k * step))
    leaving.reverse().forEach((i, k) => {
      if (hidden) {
        target.current[i] = 0
        mvs[i].jump(0)
        drops[i].jump(0)
      } else drive(i, 0, k * step)
    })
    slotsRef.current = next
    setSlots(next)
    moveActive(firstEmptyOf(next), [...landing, ...leaving])
    if (!isFull(prev) && isFull(next)) onComplete?.(clean)
  }, [value, length, land, mvs, drops, moveActive, onComplete])

  useEffect(() => {
    const was = statusRef.current
    const current = live.current
    if (status === "success") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- animation sequencing
      setVeiled(true)
      if (current.reduce) {
        openMv.jump(1)
        drops.forEach((d) => d.jump(1))
        checkMv.jump(1)
        return
      }
      animate(openMv, 1, { duration: WASH_IN, ease: EASE_STANDARD })
      drops.forEach((d, k) =>
        animate(d, 1, {
          type: "spring",
          duration: 0.3,
          bounce: 0,
          delay: SINK_DELAY + k * SINK_STEP,
        })
      )
      animate(checkMv, 1, {
        type: "spring",
        duration: 0.35,
        bounce: current.bounce,
        delay: CHECK_DELAY,
      })
      return
    }
    if (was !== "success") return
    if (current.reduce) {
      openMv.jump(0)
      checkMv.jump(0)
      drops.forEach((d) => d.jump(0))
       
      setVeiled(false)
      return
    }
    animate(checkMv, 0, { duration: 0.15, ease: EASE_STANDARD })
    animate(openMv, 0, {
      duration: WASH_OUT,
      ease: EASE_STANDARD,
      delay: 0.06,
    }).then(() => {
       
      if (openMv.get() === 0) setVeiled(false)
    })
    drops.forEach((d) =>
      animate(d, 0, {
        type: "spring",
        duration: 0.3,
        bounce: 0,
        delay: 0.1,
      })
    )
  }, [status, openMv, checkMv, drops])

  useEffect(() => {
    if (status !== "error") return
    const filled = slotsRef.current
      .map((c, i) => (c ? i : -1))
      .filter((i) => i >= 0)
    if (!filled.length) return
    filled.reverse()
    draining.current = true
    const current = live.current
    const step = current.reduce ? 0 : current.cascade
    filled.forEach((i, k) => drive(i, 0, k * step))
    moveActive(
      0,
      slotsRef.current.map((_, j) => j)
    )
    clearTimeout(drainTimer.current)
    drainTimer.current = setTimeout(
      () => {
        draining.current = false
        commit(Array.from({ length }, () => ""))
      },
      current.reduce ? 300 : (filled.length - 1) * step + current.settle * 1000
    )
  }, [status, drive, moveActive, commit, length])

  useEffect(() => {
    statusRef.current = status
  }, [status])

  useEffect(() => () => clearTimeout(drainTimer.current), [])

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus])

  const view =
    slots.length === length
      ? slots
      : Array.from({ length }, (_, i) => slots[i] ?? "")
  const showCaret =
    caret &&
    focused &&
    !disabled &&
    !veiled &&
    status !== "success" &&
    (status === "error" || !view[active])

  return (
    <div
      className={cn("code-slots", className)}
      style={
        {
          "--cs-accent": accentColor,
          "--cs-ink": inkColor,
          "--cs-slot": slotColor,
          "--cs-digit": digitColor,
          "--cs-danger": dangerColor,
          "--cs-size": `${slotSize}px`,
          "--cs-height": `${height}px`,
          "--cs-gap": `${gap}px`,
          "--cs-radius": `${Math.min(radius, slotSize / 2)}px`,
          "--cs-font": `${Math.round(slotSize * 0.5)}px`,
        } as React.CSSProperties
      }
    >
      <div
        ref={rowRef}
        className="code-slots__row"
        data-status={status}
        data-focused={focused ? "" : undefined}
        data-disabled={disabled ? "" : undefined}
        onMouseDown={onRowMouseDown}
      >
        <input
          ref={inputRef}
          id={inputId}
          className="code-slots__input"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          value=""
          maxLength={length}
          aria-label={ariaLabel}
          aria-invalid={status === "error"}
          aria-describedby={
            describedById ? `${uid}-count ${describedById}` : `${uid}-count`
          }
          disabled={disabled}
          readOnly={status === "success"}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onChange={onInput}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {view.map((ch, i) => (
          <Slot
            key={i}
            mv={mvs[i]}
            drop={drops[i]}
            char={mask && ch ? "•" : ch}
            active={focused && i === active}
            rise={rise}
            sink={Math.round(height * 0.5)}
          />
        ))}
        <motion.span
          className="code-slots__wash"
          aria-hidden="true"
          style={{ clipPath: washClip }}
        >
          <motion.span
            className="code-slots__check"
            style={{ transform: checkTransform, opacity: checkOpacity }}
          >
            <Check size={Math.round(slotSize * 0.6)} strokeWidth={2.4} />
          </motion.span>
        </motion.span>
        <motion.span
          className="code-slots__caret"
          aria-hidden="true"
          data-show={showCaret ? "" : undefined}
          style={{ transform: caretTransform }}
        >
          <span key={active} className="code-slots__caret-line" />
        </motion.span>
      </div>
      <span id={`${uid}-count`} className="code-slots__sr" aria-live="polite">
        {status === "success"
          ? "Code accepted"
          : `${view.filter(Boolean).length} of ${length} digits entered`}
      </span>
    </div>
  )
}

function Slot({
  mv,
  drop,
  char,
  active,
  rise,
  sink,
}: {
  mv: ReturnType<typeof motionValue<number>>
  drop: ReturnType<typeof motionValue<number>>
  char: string
  active: boolean
  rise: number
  sink: number
}) {
  const [shown, setShown] = useState(char)
  if (char && char !== shown) setShown(char)
  const fill = useTransform(mv, (t) => `scale(${Math.max(t, 0)})`)
  const lift = useTransform(() => {
    const t = mv.get()
    const d = drop.get()
    return `translateY(${(1 - t) * rise + Math.max(d, 0) * sink}px)`
  })
  const ink = useTransform(() => {
    const t = mv.get()
    const d = drop.get()
    return clamp01(t) * (1 - clamp01(d / SINK_FADE))
  })
  return (
    <span
      className="code-slots__slot"
      data-active={active ? "" : undefined}
      data-filled={char ? "" : undefined}
      aria-hidden="true"
    >
      <motion.span className="code-slots__fill" style={{ transform: fill }} />
      {shown ? (
        <motion.span
          className="code-slots__digit"
          style={{ transform: lift, opacity: ink }}
        >
          {shown}
        </motion.span>
      ) : null}
    </span>
  )
}
