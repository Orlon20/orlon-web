"use client"

import type { MascotMood } from "@/components/icons/orlon-mascot"
import {
  OruSprite,
  type OruFacing,
  type OruPose,
} from "@/components/icons/oru-sprite"
import {
  resolveEffectiveOruMotion,
  resolveOruTintColor,
  shouldShowOruOnSurface,
  useOruCustomization,
} from "@/lib/orlon/oru-preferences"
import type { OruAccessory, OruSize } from "@/lib/orlon/oru-preferences-config"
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
  type ReactNode,
} from "react"

const GREETING_DIMS: Record<OruSize, { width: number; height: number }> = {
  compact: { width: 34, height: 21 },
  default: { width: 42, height: 26 },
  large: { width: 50, height: 31 },
}

const EDGE_PADDING = 4
const GREETING_WALK_SPEED = 46

type StageZone = "top" | "left" | "right"
type StageActivity = "idle" | "peek" | "walk" | "ambient" | "interaction" | "mood"

type StageState = {
  zone: StageZone
  pose: OruPose
  facing: OruFacing
  offset: number
  activity: StageActivity
}

type StageEvent =
  | { type: "top-peek"; pose: OruPose; facing: OruFacing; offset: number }
  | { type: "side-peek"; side: "left" | "right"; pose: OruPose; offset: number }
  | { type: "walk"; facing: OruFacing }
  | { type: "ambient"; pose: OruPose; facing?: OruFacing }
  | { type: "face"; facing: OruFacing }
  | { type: "interaction"; pose: OruPose }
  | { type: "mood"; pose: OruPose | null }
  | { type: "settle"; base: OruPose | null }

function reduceStage(state: StageState, event: StageEvent): StageState {
  switch (event.type) {
    case "top-peek":
      if (state.activity === "interaction" || state.activity === "mood") return state
      return {
        zone: "top",
        pose: event.pose,
        facing: event.facing,
        offset: event.offset,
        activity: "peek",
      }
    case "side-peek":
      if (state.activity === "interaction" || state.activity === "mood") return state
      return {
        zone: event.side,
        pose: event.pose,
        facing: event.side === "left" ? "right" : "left",
        offset: event.offset,
        activity: "peek",
      }
    case "walk":
      if (state.activity === "interaction" || state.activity === "mood") return state
      return {
        zone: "top",
        pose: "walk",
        facing: event.facing,
        offset: 0,
        activity: "walk",
      }
    case "ambient":
      if (state.activity === "interaction" || state.activity === "mood") return state
      return {
        zone: "top",
        pose: event.pose,
        facing: event.facing ?? state.facing,
        offset: 0,
        activity: "ambient",
      }
    case "face":
      if (state.zone !== "top" || state.activity !== "idle") return state
      if (state.facing === event.facing) return state
      return { ...state, facing: event.facing }
    case "interaction":
      return {
        zone: state.zone,
        pose: event.pose,
        facing: state.facing,
        offset: 0,
        activity: "interaction",
      }
    case "mood":
      return {
        zone: "top",
        pose: event.pose ?? "idle",
        facing: state.facing,
        offset: 0,
        activity: event.pose ? "mood" : "idle",
      }
    case "settle":
      return {
        zone: "top",
        pose: event.base ?? "idle",
        facing: state.facing,
        offset: 0,
        activity: event.base ? "mood" : "idle",
      }
  }
}

function moodToGreetingPose(mood?: MascotMood): OruPose | null {
  switch (mood) {
    case "typing":
      return "watch"
    case "sleeping":
      return "sleep"
    case "thinking":
      return "think"
    case "searching":
      return "search"
    case "research":
      return "research"
    default:
      return null
  }
}

/**
 * Interactive stage wrapping the welcome greeting so Oru moves freely around the
 * top and side edges: peeking from behind the left/right ends of the headline,
 * hopping up, strolling across the words, and reacting to hover & taps.
 */
export function GreetingMascotStage({
  mood,
  accessory: accessoryOverride,
  children,
  className,
}: {
  mood?: MascotMood
  accessory?: OruAccessory
  children: ReactNode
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
  const show = shouldShowOruOnSurface(prefEnabled, placement, "greeting")
  const [reduceSetting] = useDeviceValue("reduce-motion")
  const prefersReduced = useSystemReducedMotion()
  const systemReduced = reduceSetting === "on" || prefersReduced === true
  const effectiveMotion = resolveEffectiveOruMotion(motion, systemReduced)
  const reduceMotion =
    effectiveMotion === "reduced" || effectiveMotion === "minimal"
  const allowPlayful = effectiveMotion === "playful"

  const dims = GREETING_DIMS[size]
  const tintColor = resolveOruTintColor(tint)
  const moodPose = moodToGreetingPose(mood)

  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    update()
    document.addEventListener("visibilitychange", update)
    return () => document.removeEventListener("visibilitychange", update)
  }, [])

  const [state, dispatch] = useReducer(
    reduceStage,
    undefined,
    (): StageState => ({
      zone: "top",
      pose: moodPose ?? "idle",
      facing: "right",
      offset: 0,
      activity: moodPose ? "mood" : "idle",
    })
  )

  const topTrackRef = useRef<HTMLDivElement>(null)
  const topActorRef = useRef<HTMLButtonElement>(null)
  const xRef = useRef(0)
  const targetXRef = useRef(0)
  const readyRef = useRef(false)
  const basePoseRef = useRef<OruPose | null>(moodPose)
  const introDoneRef = useRef(false)
  const cycleRef = useRef(0)

  const maxX = useCallback(() => {
    const width = topTrackRef.current?.clientWidth ?? 0
    return Math.max(0, width - dims.width - EDGE_PADDING * 2)
  }, [dims.width])

  const applyTopTransform = useCallback((x: number, y: number) => {
    const el = topActorRef.current
    if (!el) return
    el.style.setProperty("--oru-x", `${x}px`)
    el.style.setProperty("--oru-y", `${y}px`)
  }, [])

  useLayoutEffect(() => {
    if (!show) {
      readyRef.current = false
      return
    }
    const track = topTrackRef.current
    const actor = topActorRef.current
    if (!track || !actor) return

    const placeInitial = () => {
      const trackWidth = track.clientWidth
      const initialX = Math.max(0, Math.round((trackWidth - dims.width) / 2))
      xRef.current = initialX
      targetXRef.current = initialX
      applyTopTransform(initialX, state.zone === "top" ? state.offset : dims.height + 8)
      readyRef.current = true
      actor.dataset.ready = "true"
    }

    if (maxX() > 0) placeInitial()

    const observer = new ResizeObserver(() => {
      const limit = maxX()
      if (limit <= 0) return
      if (!readyRef.current) {
        placeInitial()
        return
      }
      if (xRef.current > limit) {
        xRef.current = limit
        targetXRef.current = Math.min(targetXRef.current, limit)
        applyTopTransform(xRef.current, state.zone === "top" ? state.offset : dims.height + 8)
      }
    })
    observer.observe(track)
    return () => observer.disconnect()
  }, [allowPlayful, applyTopTransform, dims.height, maxX, show, state.offset, state.zone])

  useEffect(() => {
    applyTopTransform(xRef.current, state.zone === "top" ? state.offset : dims.height + 8)
  }, [applyTopTransform, dims.height, state.offset, state.zone])

  useEffect(() => {
    basePoseRef.current = moodPose
    dispatch({ type: "mood", pose: moodPose })
  }, [moodPose])

  // Opening choreography: peek up over the greeting -> pop up and wave hello!
  useEffect(() => {
    if (!show || !visible || !allowPlayful || moodPose || introDoneRef.current) {
      return
    }
    const timer = window.setTimeout(() => {
      introDoneRef.current = true
      dispatch({ type: "ambient", pose: "wave", facing: "right" })
    }, 1050)
    return () => window.clearTimeout(timer)
  }, [allowPlayful, moodPose, show, visible])

  // Auto-settle timed poses back to idle or mood.
  useEffect(() => {
    if (!visible) return
    if (state.activity !== "ambient" && state.activity !== "interaction") return
    const ms =
      state.pose === "wave"
        ? 1350
        : state.pose === "jump"
          ? 820
          : state.pose === "dance"
            ? 2400
            : 2500
    const timer = window.setTimeout(() => {
      dispatch({ type: "settle", base: basePoseRef.current })
    }, ms)
    return () => window.clearTimeout(timer)
  }, [state.activity, state.pose, visible])

  // Main playful loop: walks across the headline, ducks behind it to peek from left/right flanks, or hops/sits/jams.
  useEffect(() => {
    if (!show || !visible || !allowPlayful || moodPose) return
    if (state.activity !== "idle") return

    let seqA: number | null = null
    let seqB: number | null = null
    const waitMs = 1500 + Math.random() * 2200

    const mainTimer = window.setTimeout(() => {
      if (document.hidden) return
      const limit = maxX()
      cycleRef.current += 1
      const roll = Math.random()

      // Side-peek from the left or right flank of the greeting box!
      if (cycleRef.current % 3 === 1 || roll < 0.36) {
        const side: "left" | "right" = Math.random() < 0.5 ? "left" : "right"
        // Tuck cleanly below top track first, then slide out from side flank.
        dispatch({
          type: "top-peek",
          pose: "idle",
          facing: state.facing,
          offset: dims.height + 10,
        })
        seqA = window.setTimeout(() => {
          dispatch({
            type: "side-peek",
            side,
            pose: "look",
            offset: Math.round(dims.width * 0.24),
          })
          // Pop out onto the corresponding end of the top edge after peeking!
          seqB = window.setTimeout(() => {
            const landX = side === "left" ? Math.round(limit * 0.05) : Math.round(limit * 0.94)
            xRef.current = landX
            targetXRef.current = landX
            applyTopTransform(landX, 0)
            dispatch({
              type: "ambient",
              pose: "jump",
              facing: side === "left" ? "right" : "left",
            })
          }, 2100)
        }, 280)
        return
      }

      // Duck behind top of the greeting words and pop back up in a new spot!
      if (limit > 40 && roll < 0.58) {
        const dest =
          xRef.current < limit * 0.5
            ? Math.round(limit * (0.68 + Math.random() * 0.25))
            : Math.round(limit * (0.05 + Math.random() * 0.25))
        dispatch({
          type: "top-peek",
          pose: "idle",
          facing: state.facing,
          offset: dims.height + 10,
        })
        seqA = window.setTimeout(() => {
          xRef.current = dest
          targetXRef.current = dest
          applyTopTransform(dest, Math.round(dims.height * 0.44))
          dispatch({
            type: "top-peek",
            pose: "look",
            facing: dest > limit * 0.5 ? "left" : "right",
            offset: Math.round(dims.height * 0.44),
          })
          seqB = window.setTimeout(() => {
            dispatch({ type: "ambient", pose: "jump" })
          }, 1450)
        }, 360)
        return
      }

      // Walk smoothly across the top edge of the greeting!
      if (limit > 48 && roll < 0.86) {
        const stops = [0.04, 0.28, 0.5, 0.74, 0.95]
        const valid = stops.filter((f) => Math.abs(f * limit - xRef.current) > 48)
        const chosen = valid[Math.floor(Math.random() * valid.length)] ?? 0.5
        const dest = Math.round(limit * chosen)
        targetXRef.current = dest
        dispatch({
          type: "walk",
          facing: dest < xRef.current ? "left" : "right",
        })
        return
      }

      // Rest pose right above the greeting.
      const poses: OruPose[] = ["look", "sit", "stretch", "jam"]
      const next = poses[Math.floor(Math.random() * poses.length)] ?? "look"
      dispatch({ type: "ambient", pose: next })
    }, waitMs)

    return () => {
      window.clearTimeout(mainTimer)
      if (seqA !== null) window.clearTimeout(seqA)
      if (seqB !== null) window.clearTimeout(seqB)
    }
  }, [
    allowPlayful,
    applyTopTransform,
    dims.height,
    dims.width,
    maxX,
    moodPose,
    show,
    state.activity,
    state.facing,
    visible,
  ])

  // Steady rAF horizontal walk across top track.
  useEffect(() => {
    if (!show || !visible || !allowPlayful) return
    if (state.activity !== "walk") return

    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const diff = targetXRef.current - xRef.current
      const dist = GREETING_WALK_SPEED * dt

      if (Math.abs(diff) <= dist) {
        xRef.current = targetXRef.current
        applyTopTransform(xRef.current, 0)
        const endPoses: OruPose[] = ["look", "sit", "wave"]
        const chosen = endPoses[Math.floor(Math.random() * endPoses.length)] ?? "look"
        dispatch({ type: "ambient", pose: chosen })
        return
      }

      xRef.current += Math.sign(diff) * dist
      applyTopTransform(xRef.current, 0)
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [allowPlayful, applyTopTransform, show, state.activity, visible])

  const handleTap = () => {
    if (!show) return
    const choices: OruPose[] = reduceMotion
      ? ["wave"]
      : allowPlayful
        ? ["jump", "wave", "dance", "jam"]
        : ["wave", "stretch"]
    const next = choices[Math.floor(Math.random() * choices.length)] ?? "wave"
    dispatch({ type: "interaction", pose: next })
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!show || !allowPlayful || state.zone !== "top" || state.activity !== "idle") return
    const rect = topActorRef.current?.getBoundingClientRect()
    if (!rect) return
    const center = rect.left + rect.width / 2
    if (Math.abs(event.clientX - center) > 28) {
      dispatch({ type: "face", facing: event.clientX < center ? "left" : "right" })
    }
  }

  const leftActive = state.zone === "left"
  const rightActive = state.zone === "right"

  return (
    <div
      onPointerMove={handlePointerMove}
      className={cn("relative inline-flex max-w-full flex-col items-center", className)}
    >
      {/* Top perimeter rail spanning just above the greeting words */}
      {show && (
        <div
          ref={topTrackRef}
          style={{
            height: `${dims.height + 14}px`,
            clipPath: "inset(-24px -24px 0px -24px)",
          }}
          className="pointer-events-none relative mb-3 w-[min(22rem,84vw)] max-md:in-data-[keyboard=open]:hidden"
        >
          <button
            ref={topActorRef}
            type="button"
            tabIndex={-1}
            data-oru-mascot=""
            data-ready="false"
            aria-label="Oru, the Orlon mascot"
            title="Oru"
            onClick={handleTap}
            onPointerDown={(event) => event.preventDefault()}
            style={{
              width: `${dims.width}px`,
              height: `${dims.height}px`,
              color: tintColor,
              transform: "translate3d(var(--oru-x, 0px), var(--oru-y, 0px), 0)",
              transition:
                state.activity === "walk"
                  ? "opacity 160ms ease"
                  : "transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease",
            }}
            className={cn(
              "pointer-events-auto absolute bottom-0 left-0 cursor-pointer border-0 bg-transparent p-0 opacity-0 select-none [touch-action:manipulation] data-[ready=true]:opacity-100",
              state.zone !== "top" && "pointer-events-none",
              !tintColor && "text-foreground"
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
      )}

      {/* Center greeting row with left & right side-peek slots */}
      <div className="relative inline-flex max-w-full items-center justify-center">
        {show && (
          <div
            aria-hidden={!leftActive}
            style={{
              width: `${dims.width + 6}px`,
              height: `${dims.height + 8}px`,
            }}
            className="pointer-events-none absolute top-0 right-[calc(100%-6px)] hidden overflow-hidden sm:flex sm:items-center sm:justify-end"
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label="Oru peeking from the left"
              onClick={handleTap}
              onPointerDown={(event) => event.preventDefault()}
              style={{
                width: `${dims.width}px`,
                height: `${dims.height}px`,
                color: tintColor,
                transform: leftActive
                  ? "translate3d(8px, 0, 0) rotate(-18deg)"
                  : `translate3d(${dims.width + 12}px, 0, 0) rotate(-18deg)`,
                transition: "transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
              }}
              className={cn(
                "cursor-pointer border-0 bg-transparent p-0 select-none [touch-action:manipulation]",
                leftActive ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
                !tintColor && "text-foreground"
              )}
            >
              <OruSprite
                pose={leftActive ? state.pose : "look"}
                facing="right"
                accessory={accessory}
                animate={!reduceMotion}
                paused={!visible || !leftActive}
                className="size-full"
              />
            </button>
          </div>
        )}

        <div className="relative z-10">{children}</div>

        {show && (
          <div
            aria-hidden={!rightActive}
            style={{
              width: `${dims.width + 6}px`,
              height: `${dims.height + 8}px`,
            }}
            className="pointer-events-none absolute top-0 left-[calc(100%-6px)] hidden overflow-hidden sm:flex sm:items-center sm:justify-start"
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label="Oru peeking from the right"
              onClick={handleTap}
              onPointerDown={(event) => event.preventDefault()}
              style={{
                width: `${dims.width}px`,
                height: `${dims.height}px`,
                color: tintColor,
                transform: rightActive
                  ? "translate3d(-8px, 0, 0) rotate(18deg)"
                  : `translate3d(-${dims.width + 12}px, 0, 0) rotate(18deg)`,
                transition: "transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
              }}
              className={cn(
                "cursor-pointer border-0 bg-transparent p-0 select-none [touch-action:manipulation]",
                rightActive ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
                !tintColor && "text-foreground"
              )}
            >
              <OruSprite
                pose={rightActive ? state.pose : "look"}
                facing="left"
                accessory={accessory}
                animate={!reduceMotion}
                paused={!visible || !rightActive}
                className="size-full"
              />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
