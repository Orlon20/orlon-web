"use client"

import { cn } from "@/lib/utils"
import { useReducedMotion } from "motion/react"
import { useId } from "react"

export type MascotMood =
  | "idle"
  | "typing"
  | "thinking"
  | "searching"
  | "research"
  | "image"
  | "error"
  | "sleeping"

export type MascotPlacement = "greeting" | "composer"

type OrlonMascotProps = {
  mood?: MascotMood
  placement?: MascotPlacement
  className?: string
  title?: string
}

const MOOD_TITLES: Record<MascotMood, string> = {
  idle: "Orlon",
  typing: "Orlon is listening",
  thinking: "Orlon is thinking",
  searching: "Orlon is searching the web",
  research: "Orlon is doing Deep Research",
  image: "Orlon is creating an image",
  error: "Something went wrong",
  sleeping: "Orlon is resting",
}

/**
 * Orlon's signature pixel buddy.
 * Uses one consistent silhouette across every surface and expresses live chat
 * state via eye cutouts and tiny pixel accessories without introducing clutter.
 */
export function OrlonMascot({
  mood = "idle",
  placement = "greeting",
  className,
  title,
}: OrlonMascotProps) {
  const maskId = useId()
  const reduceMotion = useReducedMotion()
  const animate = !reduceMotion

  // Where the eyes naturally gaze during typing depends on where he sits:
  // above the greeting he looks down toward the composer; inside the
  // composer's right controls he glances left toward what the user is typing.
  const eyeShift =
    mood === "typing"
      ? placement === "greeting"
        ? "translate(0px, 1px)"
        : "translate(-1px, 0px)"
      : mood === "thinking"
        ? "translate(-1px, -1px)"
        : mood === "image"
          ? "translate(1px, 0px)"
          : undefined

  const showWave = mood === "idle" && placement === "greeting" && animate
  const isRightArmRaised = showWave || mood === "image"

  return (
    <span
      role="img"
      aria-label={title ?? MOOD_TITLES[mood]}
      title={title ?? MOOD_TITLES[mood]}
      data-mascot-mood={mood}
      data-mascot-placement={placement}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center select-none",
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
            <g
              style={eyeShift ? { transform: eyeShift } : undefined}
              className={cn(
                animate && mood === "idle" && "orlon-mascot-blink",
                animate && mood === "searching" && "orlon-mascot-scan"
              )}
            >
              {mood === "sleeping" ? (
                <>
                  <rect x="6" y="6" width="2" height="1" fill="black" />
                  <rect x="10" y="6" width="2" height="1" fill="black" />
                </>
              ) : mood === "error" ? (
                <>
                  {/* Wide left eye + raised squinted right eye = puzzled look */}
                  <rect x="6" y="5" width="2" height="2" fill="black" />
                  <rect x="10" y="5" width="2" height="1" fill="black" />
                </>
              ) : (
                <>
                  <rect x="6" y="5" width="2" height="2" fill="black" />
                  <rect x="10" y="5" width="2" height="2" fill="black" />
                </>
              )}
            </g>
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
          {/* Right arm (resting unless waving or holding paintbrush) */}
          {!isRightArmRaised && <rect x="14" y="6" width="1" height="2" />}
          {mood === "image" && <rect x="14" y="5" width="1" height="2" />}
          {/* Feet */}
          <rect x="5" y="10" width="3" height="1" />
          <rect x="10" y="10" width="3" height="1" />
        </g>

        {/* Idle homepage friendly wave */}
        {showWave && (
          <g fill="currentColor" className="orlon-mascot-wave">
            <rect x="14" y="5" width="1" height="2" />
            <rect x="15" y="3" width="1" height="2" />
          </g>
        )}

        {/* Deep Research: tiny pixel glasses */}
        {mood === "research" && (
          <g>
            {/* Dark/silver high-contrast frames over the white/dark face */}
            <g fill="#71717a">
              {/* Top rims */}
              <rect x="5" y="4" width="3" height="1" />
              <rect x="10" y="4" width="3" height="1" />
              {/* Outer rims + bridge + temple tips */}
              <rect x="4" y="5" width="2" height="1" />
              <rect x="8" y="5" width="2" height="1" />
              <rect x="12" y="5" width="2" height="1" />
              <rect x="5" y="6" width="1" height="1" />
              <rect x="12" y="6" width="1" height="1" />
              {/* Bottom rims */}
              <rect x="5" y="7" width="3" height="1" />
              <rect x="10" y="7" width="3" height="1" />
            </g>
            {/* Subtle blue-white pixel lens glint */}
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
            {/* Wooden handle */}
            <rect x="15" y="5" width="1" height="2" fill="#a1a1aa" />
            {/* Metal ferrule */}
            <rect x="16" y="4" width="1" height="1" fill="#d4d4d8" />
            {/* Paint-dipped bristles */}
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
