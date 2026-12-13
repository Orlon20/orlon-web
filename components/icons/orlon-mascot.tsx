"use client"

import type {
  OruAccessory,
  OruMotion,
} from "@/lib/orlon/oru-preferences-config"
import { useDeviceValue } from "@/lib/user-preference-store/device-values"
import { cn } from "@/lib/utils"
import { useSystemReducedMotion } from "@/app/hooks/use-system-reduced-motion"
import { useEffect, useId, useRef, useState } from "react"
import { OruAccessoryLayer } from "./oru-accessories"

export type MascotMood =
  | "idle"
  | "typing"
  | "thinking"
  | "generating"
  | "building"
  | "searching"
  | "research"
  | "image"
  | "error"
  | "sleeping"

export type MascotPlacement = "greeting" | "composer"

type OrlonMascotProps = {
  mood?: MascotMood
  placement?: MascotPlacement
  accessory?: OruAccessory
  motion?: OruMotion
  tintColor?: string
  interactive?: boolean
  className?: string
  title?: string
}

const MOOD_TITLES: Record<MascotMood, string> = {
  idle: "Orlon",
  typing: "Orlon is listening",
  thinking: "Orlon is thinking",
  generating: "Orlon is writing",
  building: "Orlon is building",
  searching: "Orlon is searching the web",
  research: "Orlon is doing Deep Research",
  image: "Orlon is creating an image",
  error: "Something went wrong",
  sleeping: "Orlon is resting",
}

const SCAN_OFFSETS = [0, -1, 0, 1] as const

/**
 * Orlon's signature pixel buddy.
 * Uses one consistent silhouette across every surface and expresses live chat
 * state via eye cutouts and tiny pixel accessories without introducing clutter.
 */
export function OrlonMascot({
  mood = "idle",
  placement = "greeting",
  accessory = "none",
  motion = "playful",
  tintColor,
  interactive = true,
  className,
  title,
}: OrlonMascotProps) {
  const maskId = useId()
  const systemReduceMotion = useSystemReducedMotion()
  const [reduceMotionPref] = useDeviceValue("reduce-motion", "off")
  const motionAllowed = !systemReduceMotion && reduceMotionPref !== "on"
  const animate = motionAllowed && motion !== "minimal"
  const [scanTick, setScanTick] = useState(0)
  const [hopping, setHopping] = useState(false)
  const hopTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (mood !== "searching" || !animate) return
    const timer = window.setInterval(() => {
      setScanTick((tick) => (tick + 1) % SCAN_OFFSETS.length)
    }, 380)
    return () => window.clearInterval(timer)
  }, [animate, mood])

  useEffect(() => {
    return () => {
      if (hopTimerRef.current !== null) {
        window.clearTimeout(hopTimerRef.current)
      }
    }
  }, [])

  const triggerHop = () => {
    if (!interactive || !animate) return
    if (hopTimerRef.current !== null) {
      window.clearTimeout(hopTimerRef.current)
    }
    setHopping(false)
    window.requestAnimationFrame(() => {
      setHopping(true)
    })
    hopTimerRef.current = window.setTimeout(() => {
      setHopping(false)
      hopTimerRef.current = null
    }, 750)
  }

  // Compute exact integer eye coordinates instead of CSS transforms inside <mask>,
  // so gaze shifts and eye scans render crisply in every browser engine.
  const eyeDx =
    mood === "searching" && animate
      ? SCAN_OFFSETS[scanTick]
      : mood === "typing"
        ? placement === "greeting"
          ? 0
          : -1
        : mood === "thinking"
          ? -1
          : mood === "image"
            ? 1
            : 0

  const eyeDy =
    mood === "typing"
      ? placement === "greeting"
        ? 1
        : 0
      : mood === "thinking"
        ? -1
        : mood === "building"
          ? 1
          : 0

  const showWave =
    animate &&
    (hopping ||
      (mood === "idle" &&
        placement === "greeting" &&
        motion === "playful"))
  const isRightArmRaised =
    showWave || mood === "image" || mood === "building"

  const canClick = interactive && animate

  return (
    <span
      role={canClick ? "button" : "img"}
      tabIndex={canClick ? 0 : undefined}
      onClick={canClick ? triggerHop : undefined}
      onKeyDown={
        canClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault()
                triggerHop()
              }
            }
          : undefined
      }
      aria-label={title ?? MOOD_TITLES[mood]}
      title={title ?? MOOD_TITLES[mood]}
      data-oru-mascot=""
      data-mascot-mood={mood}
      data-mascot-placement={placement}
      style={tintColor ? { color: tintColor } : undefined}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center select-none transition-transform duration-150",
        canClick &&
          "cursor-pointer touch-manipulation active:scale-95 focus-visible:outline-none focus-visible:ring-ring focus-visible:ring-[3px]",
        animate &&
          !hopping &&
          mood === "idle" &&
          motion === "playful" &&
          "orlon-mascot-idle-float",
        hopping && "orlon-mascot-happy-hop",
        animate && mood === "thinking" && "orlon-mascot-bob",
        animate && mood === "error" && "orlon-mascot-confused",
        mood === "sleeping" && "opacity-75",
        className
      )}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 18 14"
        shapeRendering="crispEdges"
        aria-hidden="true"
        className="size-full overflow-visible"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="18" height="14" fill="white" />
            {mood === "sleeping" ? (
              <>
                <rect x="6" y="6" width="2" height="1" fill="black" />
                <rect x="10" y="6" width="2" height="1" fill="black" />
              </>
            ) : mood === "error" ? (
              <>
                <rect x="6" y="5" width="2" height="2" fill="black" />
                <rect x="10" y="5" width="2" height="1" fill="black" />
              </>
            ) : (
              <>
                <rect x={6 + eyeDx} y={5 + eyeDy} width="2" height="2" fill="black" />
                <rect x={10 + eyeDx} y={5 + eyeDy} width="2" height="2" fill="black" />
              </>
            )}
          </mask>
        </defs>

        {/* Core Orlon pixel mascot geometry (12x9 silhouette centered at x=3..14, y=2..10) */}
        <g
          fill="currentColor"
          mask={`url(#${maskId})`}
          transform={mood === "sleeping" ? "translate(0 1)" : undefined}
        >
          {/* Ears */}
          <rect x="6" y="2" width="2" height="1" />
          <rect x="10" y="2" width="2" height="1" />
          {/* Forehead */}
          <rect x="5" y="3" width="8" height="1" />
          {/* Main head & torso */}
          <rect x="4" y="4" width="10" height="6" />
          {/* Left arm */}
          <rect x="3" y="6" width="1" height="2" />
          {/* Right arm */}
          {!isRightArmRaised && <rect x="14" y="6" width="1" height="2" />}
          {mood === "image" && <rect x="14" y="5" width="1" height="2" />}
          {mood === "building" && <rect x="14" y="5" width="1" height="2" />}
          {/* Feet */}
          <rect x="5" y="10" width="3" height="1" />
          <rect x="10" y="10" width="3" height="1" />
        </g>

        {/* Custom pixel accessory */}
        <OruAccessoryLayer
          accessory={accessory}
          dy={mood === "sleeping" ? 1 : 0}
          hideHeadgear={mood === "building"}
          hideGlasses={mood === "research"}
        />

        {/* 3D builds: a hammer and a hard hat. */}
        {mood === "building" && (
          <>
            <g className={animate ? "orlon-mascot-build" : undefined}>
              <rect x="15" y="4" width="1" height="3" fill="#92400e" />
              <rect x="14" y="3" width="3" height="1" fill="#d4d4d8" />
              <rect x="14" y="3" width="1" height="1" fill="#f8fafc" />
            </g>
            <g>
              <rect x="5" y="1" width="8" height="2" fill="#f59e0b" />
              <rect x="6" y="1" width="6" height="1" fill="#fde68a" />
              <rect x="3" y="3" width="12" height="1" fill="#fbbf24" />
              <rect x="8" y="2" width="1" height="1" fill="#d97706" />
            </g>
          </>
        )}

        {/* Idle natural blink */}
        {mood === "idle" && animate && (
          <g fill="currentColor" className="orlon-mascot-eyelids">
            <rect x="6" y="5" width="2" height="1" />
            <rect x="10" y="5" width="2" height="1" />
          </g>
        )}

        {/* Friendly wave */}
        {showWave && (
          <g fill="currentColor" className="orlon-mascot-wave">
            <rect x="14" y="5" width="1" height="2" />
            <rect x="15" y="3" width="1" height="2" />
          </g>
        )}

        {/* Deep Research: tiny pixel glasses */}
        {mood === "research" && (
          <g>
            <g fill="#71717a">
              <rect x="5" y="4" width="3" height="1" />
              <rect x="10" y="4" width="3" height="1" />
              <rect x="4" y="5" width="2" height="1" />
              <rect x="8" y="5" width="2" height="1" />
              <rect x="12" y="5" width="2" height="1" />
              <rect x="5" y="6" width="1" height="1" />
              <rect x="12" y="6" width="1" height="1" />
              <rect x="5" y="7" width="3" height="1" />
              <rect x="10" y="7" width="3" height="1" />
            </g>
            <g
              fill="#38bdf8"
              className={animate ? "orlon-mascot-glint" : undefined}
            >
              <rect x="6" y="5" width="1" height="1" />
              <rect x="10" y="5" width="1" height="1" />
            </g>
          </g>
        )}

        {/* Image generation: tiny pixel paintbrush */}
        {mood === "image" && (
          <g className={animate ? "orlon-mascot-paint" : undefined}>
            <rect x="15" y="5" width="1" height="2" fill="#a1a1aa" />
            <rect x="16" y="4" width="1" height="1" fill="#d4d4d8" />
            <rect x="16" y="3" width="1" height="1" fill="#fbbf24" />
            <rect x="17" y="2" width="1" height="1" fill="#f59e0b" />
          </g>
        )}

        {/* Thinking: tiny pixel thought dots */}
        {mood === "thinking" && (
          <g fill="currentColor" opacity="0.72">
            <rect
              x="14"
              y="1"
              width="1"
              height="1"
              className={animate ? "orlon-mascot-dot-1" : undefined}
            />
            <rect
              x="16"
              y="0"
              width="1"
              height="1"
              className={animate ? "orlon-mascot-dot-2" : undefined}
            />
          </g>
        )}

        {/* Error: tiny confused pixel question mark */}
        {mood === "error" && (
          <g fill="#f59e0b">
            <rect x="15" y="0" width="2" height="1" />
            <rect x="17" y="1" width="1" height="1" />
            <rect x="16" y="2" width="1" height="1" />
            <rect x="16" y="4" width="1" height="1" />
          </g>
        )}

        {/* Inactive sleeping: tiny floating pixel 'z' */}
        {mood === "sleeping" && (
          <g
            fill="currentColor"
            opacity="0.7"
            className={animate ? "orlon-mascot-zzz" : undefined}
          >
            <rect x="14" y="1" width="3" height="1" />
            <rect x="15" y="2" width="1" height="1" />
            <rect x="14" y="3" width="3" height="1" />
          </g>
        )}
      </svg>
    </span>
  )
}
