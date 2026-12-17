"use client"

import {
  OruSprite,
  type OruFacing,
  type OruPose,
} from "@/components/icons/oru-sprite"
import type { MascotMood } from "@/components/icons/orlon-mascot"
import {
  getOruComposerDimensions,
  resolveEffectiveOruMotion,
  resolveOruTintColor,
  shouldShowOruOnSurface,
  useOruCustomization,
  type OruAccessory,
} from "@/lib/orlon/oru-preferences"
import { useDeviceValue } from "@/lib/user-preference-store/device-values"
import { cn } from "@/lib/utils"
import { useSystemReducedMotion } from "@/app/hooks/use-system-reduced-motion"
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react"

/**
 * Oru lives on the composer's top edge rather than inside it.
 *
 * A small reducer is the only state machine: ambient gestures only run from
 * idle, mood changes always win, and a click gesture cannot start until the
 * previous one has finished. Walking is imperative (a rAF writes one CSS
 * variable), so the component renders only when a pose actually changes.
 */

const EDGE_PADDING = 2
const WALK_SPEED = 28

type OruActivity = "idle" | "ambient" | "mood" | "interaction"
type AmbientPose = "walk" | "sit" | "look" | "stretch" | "jam"
type InteractionPose = "wave" | "jump" | "dance" | "stretch" | "jam"

type OruState = {
  pose: OruPose
  facing: OruFacing
  activity: OruActivity
}

type OruEvent =
  | { type: "ambient"; pose: AmbientPose; facing?: OruFacing }
  | { type: "interaction"; pose: InteractionPose }
  | { type: "mood"; pose: OruPose | null }
  | { type: "finish"; base: OruPose | null }

const ACTION_MS: Partial<Record<OruPose, number>> = {
  sit: 2800,
  look: 2200,
  stretch: 2400,
  wave: 1320,
  jump: 840,
  dance: 2880,
  jam: 3200,
}

function poseForMood(mood: MascotMood): OruPose | null {
  switch (mood) {
    case "idle":
      return null
    case "typing":
      return "watch"
    case "thinking":
      return "think"
    case "generating":
      return "work"
    case "building":
      return "build"
    case "searching":
      return "search"
    case "research":
      return "research"
    case "image":
      return "paint"
    case "sleeping":
      return "sleep"
    case "error":
      return "error"
  }
}

function reduceOru(state: OruState, event: OruEvent): OruState {
  switch (event.type) {
    case "ambient":
      if (state.activity === "mood" || state.activity === "interaction") {
        return state
      }
      return {
        pose: event.pose,
        facing: event.facing ?? state.facing,
        activity: "ambient",
      }

    case "interaction":
      if (state.activity === "interaction") return state
      return { pose: event.pose, facing: state.facing, activity: "interaction" }

    case "mood": {
      const pose = event.pose ?? "idle"
      const activity = event.pose ? "mood" : "idle"
      if (state.pose === pose && state.activity === activity) return state
      return { ...state, pose, activity }
    }

    case "finish": {
      const pose = event.base ?? "idle"
      const activity = event.base ? "mood" : "idle"
      if (state.pose === pose && state.activity === activity) return state
      return { ...state, pose, activity }
    }
  }
}

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min)
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

/** Tab visibility, without making the companion render while hidden. */
function usePageVisible() {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    update()
    document.addEventListener("visibilitychange", update)
    return () => document.removeEventListener("visibilitychange", update)
  }, [])

  return visible
}

export function OruCompanion({
  mood,
  accessory: accessoryOverride,
  className,
}: {
  mood: MascotMood
  accessory?: OruAccessory
  className?: string
}) {
  const {
    enabled: prefEnabled,
    placement,
    motion,
    size,
    worn: prefAccessory,
    tint,
  } = useOruCustomization()
  const accessory = accessoryOverride ?? prefAccessory
  const enabled = shouldShowOruOnSurface(prefEnabled, placement, "composer")
  const [reduceSetting] = useDeviceValue("reduce-motion")
  const prefersReduced = useSystemReducedMotion()
  const systemReduced = reduceSetting === "on" || prefersReduced === true
  const effectiveMotion = resolveEffectiveOruMotion(motion, systemReduced)
  const reduceMotion =
    effectiveMotion === "reduced" || effectiveMotion === "minimal"
  const allowPlayful = effectiveMotion === "playful"

  const dimensions = getOruComposerDimensions(size)
  const tintColor = resolveOruTintColor(tint)
  const visible = usePageVisible()
  const moodPose = poseForMood(mood)

  const [state, dispatch] = useReducer(
    reduceOru,
    undefined,
    (): OruState => {
      const pose = poseForMood(mood)
      return {
        pose: pose ?? "idle",
        facing: "right",
        activity: pose ? "mood" : "idle",
      }
    }
  )

  const hostRef = useRef<HTMLDivElement>(null)
  const spriteRef = useRef<HTMLButtonElement>(null)
  const xRef = useRef(0)
  const targetRef = useRef(0)
  const placedRef = useRef(false)
  const lastAmbientRef = useRef<AmbientPose | null>(null)
  const basePoseRef = useRef<OruPose | null>(moodPose)

  const maxX = useCallback(() => {
    const width = hostRef.current?.clientWidth ?? 0
    return Math.max(0, width - dimensions.width - EDGE_PADDING * 2)
  }, [dimensions.width])

  const applyX = useCallback(() => {
    spriteRef.current?.style.setProperty("--oru-x", `${xRef.current}px`)
  }, [])

  useLayoutEffect(() => {
    if (!enabled) {
      placedRef.current = false
      return
    }
    const host = hostRef.current
    const sprite = spriteRef.current
    if (!host || !sprite) return

    const place = () => {
      xRef.current = Math.round(maxX() * 0.66)
      targetRef.current = xRef.current
      applyX()
      placedRef.current = true
      sprite.dataset.ready = "true"
    }

    if (maxX() > 0) {
      if (placedRef.current) {
        const nextMax = maxX()
        xRef.current = Math.min(xRef.current, nextMax)
        targetRef.current = Math.min(targetRef.current, nextMax)
        applyX()
        sprite.dataset.ready = "true"
      } else {
        place()
      }
    }

    const observer = new ResizeObserver(() => {
      const nextMax = maxX()
      if (nextMax <= 0) return
      if (!placedRef.current) {
        place()
        return
      }
      if (xRef.current > nextMax) {
        xRef.current = nextMax
        targetRef.current = Math.min(targetRef.current, nextMax)
        applyX()
      }
    })
    observer.observe(host)
    return () => observer.disconnect()
  }, [applyX, enabled, maxX])

  useEffect(() => {
    basePoseRef.current = moodPose
    dispatch({ type: "mood", pose: moodPose })
  }, [moodPose])

  useEffect(() => {
    if (!enabled) dispatch({ type: "finish", base: basePoseRef.current })
  }, [enabled])

  useEffect(() => {
    if (!visible) dispatch({ type: "finish", base: basePoseRef.current })
  }, [visible])

  // Switching to calm/minimal/reduced-motion settles any active wandering.
  const wasPlayfulRef = useRef(allowPlayful)
  useEffect(() => {
    if (!allowPlayful && wasPlayfulRef.current) {
      dispatch({ type: "finish", base: basePoseRef.current })
    }
    wasPlayfulRef.current = allowPlayful
  }, [allowPlayful])

  // Playful idle clock: randomized pause, then an intentional walk or gesture.
  useEffect(() => {
    if (!enabled || !visible || !allowPlayful || moodPose) return
    if (state.activity !== "idle") return

    const timer = window.setTimeout(() => {
      if (document.hidden) return
      const limit = maxX()

      if (limit > 40 && Math.random() < 0.44) {
        const direction = Math.random() < 0.5 ? -1 : 1
        const distance = randomBetween(
          45,
          Math.min(150, Math.max(45, limit - 8))
        )
        let target = xRef.current + direction * distance
        if (target < EDGE_PADDING || target > limit - EDGE_PADDING) {
          target = xRef.current - direction * distance
        }
        target = clamp(target, EDGE_PADDING, limit - EDGE_PADDING)

        if (Math.abs(target - xRef.current) > 14) {
          targetRef.current = target
          lastAmbientRef.current = "walk"
          dispatch({
            type: "ambient",
            pose: "walk",
            facing: target < xRef.current ? "left" : "right",
          })
          return
        }
      }

      const pool: AmbientPose[] = ["sit", "look", "stretch", "jam"]
      const choices = pool.filter((pose) => pose !== lastAmbientRef.current)
      const next =
        choices[Math.floor(Math.random() * choices.length)] ?? "look"
      lastAmbientRef.current = next
      dispatch({ type: "ambient", pose: next })
    }, randomBetween(2800, 7400))

    return () => window.clearTimeout(timer)
  }, [
    allowPlayful,
    enabled,
    maxX,
    moodPose,
    state.activity,
    visible,
  ])

  // Ambient and click gestures return to the current mood by themselves.
  useEffect(() => {
    if (!visible) return
    if (state.activity !== "ambient" && state.activity !== "interaction") return
    if (state.pose === "walk") return

    const duration = ACTION_MS[state.pose]
    if (!duration) {
      dispatch({ type: "finish", base: basePoseRef.current })
      return
    }

    const timer = window.setTimeout(() => {
      dispatch({ type: "finish", base: basePoseRef.current })
    }, duration)
    return () => window.clearTimeout(timer)
  }, [state.activity, state.pose, visible])

  // Walk to the chosen spot with a steady gait.
  useEffect(() => {
    if (!enabled || !visible || !allowPlayful) return
    if (state.activity !== "ambient" || state.pose !== "walk") return

    let raf = 0
    let last = performance.now()

    const step = (now: number) => {
      const elapsed = Math.min(0.05, (now - last) / 1000)
      last = now
      const remaining = targetRef.current - xRef.current
      const distance = WALK_SPEED * elapsed

      if (Math.abs(remaining) <= distance) {
        xRef.current = targetRef.current
        applyX()
        dispatch({ type: "finish", base: basePoseRef.current })
        return
      }

      xRef.current += Math.sign(remaining) * distance
      applyX()
      raf = requestAnimationFrame(step)
    }

    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [allowPlayful, applyX, enabled, state.activity, state.pose, visible])

  const handleClick = () => {
    if (!enabled || state.activity === "interaction") return
    const pool: InteractionPose[] = reduceMotion
      ? ["wave"]
      : effectiveMotion === "calm"
        ? ["wave", "stretch"]
        : ["wave", "jump", "dance", "jam", "stretch"]
    const next = pool[Math.floor(Math.random() * pool.length)]
    dispatch({ type: "interaction", pose: next })
  }

  if (!enabled) return null

  return (
    <div
      ref={hostRef}
      style={{ height: `${dimensions.height}px` }}
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-[calc(100%+1px)] z-(--z-raised)",
        className
      )}
    >
      <button
        ref={spriteRef}
        type="button"
        tabIndex={-1}
        aria-label="Oru, the Orlon companion"
        title="Oru"
        data-ready="false"
        onClick={handleClick}
        onPointerDown={(event) => event.preventDefault()}
        style={{
          width: `${dimensions.width}px`,
          height: `${dimensions.height}px`,
          color: tintColor,
        }}
        className={cn(
          "oru-sprite-button pointer-events-auto absolute bottom-0 left-0 cursor-pointer border-0 bg-transparent p-0 select-none [touch-action:manipulation]",
          !tintColor && "text-foreground/85"
        )}
      >
        <OruSprite
          pose={state.pose}
          facing={state.facing}
          accessory={accessory}
          animate={!reduceMotion}
          paused={!visible}
          className="size-full"
        />
      </button>
    </div>
  )
}
