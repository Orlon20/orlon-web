"use client"

import type { OruAccessory } from "@/lib/orlon/oru-preferences-config"
import { cn } from "@/lib/utils"
import { memo, useId, type CSSProperties, type ReactNode } from "react"
import { OruAccessoryLayer } from "./oru-accessories"

/**
 * Oru's animated sprite.
 *
 * The mascot is drawn on the same 18x14 pixel grid as OrlonMascot, cropped to
 * the 18x11 rows he occupies. Every pose is a real set of whole-pixel frames;
 * CSS only steps between them via `steps(1, end)` so pixels stay crisp.
 */

export type OruPose =
  | "idle"
  | "walk"
  | "sit"
  | "look"
  | "stretch"
  | "watch"
  | "think"
  | "work"
  | "build"
  | "search"
  | "research"
  | "paint"
  | "sleep"
  | "error"
  | "wave"
  | "jump"
  | "dance"
  | "jam"

export type OruFacing = "left" | "right"

type EyeVariant = "center" | "left" | "right" | "up" | "down" | "blink" | "error"

const EYE_CUTOUTS: Record<EyeVariant, ReactNode> = {
  center: (
    <>
      <rect x="6" y="5" width="2" height="2" fill="black" />
      <rect x="10" y="5" width="2" height="2" fill="black" />
    </>
  ),
  left: (
    <>
      <rect x="5" y="5" width="2" height="2" fill="black" />
      <rect x="9" y="5" width="2" height="2" fill="black" />
    </>
  ),
  right: (
    <>
      <rect x="7" y="5" width="2" height="2" fill="black" />
      <rect x="11" y="5" width="2" height="2" fill="black" />
    </>
  ),
  up: (
    <>
      <rect x="6" y="4" width="2" height="2" fill="black" />
      <rect x="10" y="4" width="2" height="2" fill="black" />
    </>
  ),
  down: (
    <>
      <rect x="6" y="6" width="2" height="2" fill="black" />
      <rect x="10" y="6" width="2" height="2" fill="black" />
    </>
  ),
  blink: (
    <>
      <rect x="6" y="6" width="2" height="1" fill="black" />
      <rect x="10" y="6" width="2" height="1" fill="black" />
    </>
  ),
  error: (
    <>
      <rect x="6" y="5" width="2" height="2" fill="black" />
      <rect x="10" y="5" width="2" height="1" fill="black" />
    </>
  ),
}

type LimbProps = {
  leftArm?: ReactNode
  rightArm?: ReactNode
  feet?: ReactNode
}

const REST_LEFT_ARM = <rect x="3" y="6" width="1" height="2" />
const REST_RIGHT_ARM = <rect x="14" y="6" width="1" height="2" />
const REST_FEET = (
  <>
    <rect x="5" y="10" width="3" height="1" />
    <rect x="10" y="10" width="3" height="1" />
  </>
)

/** Shared silhouette: ears, forehead, head/torso, then per-pose limbs. */
function CoreBody({
  maskId,
  transform,
  leftArm = REST_LEFT_ARM,
  rightArm = REST_RIGHT_ARM,
  feet = REST_FEET,
}: LimbProps & {
  maskId: string
  transform?: string
}) {
  return (
    <g mask={`url(#${maskId})`} transform={transform}>
      <rect x="6" y="2" width="2" height="1" />
      <rect x="10" y="2" width="2" height="1" />
      <rect x="5" y="3" width="8" height="1" />
      <rect x="4" y="4" width="10" height="6" />
      {leftArm}
      {rightArm}
      {feet}
    </g>
  )
}

const POSE_DURATION: Partial<Record<OruPose, number>> = {
  idle: 3.2,
  walk: 0.44,
  sit: 2.8,
  look: 2.2,
  stretch: 2.4,
  think: 2.0,
  work: 0.84,
  build: 0.88,
  search: 1.12,
  research: 1.8,
  paint: 0.96,
  sleep: 3.4,
  error: 1.6,
  wave: 1.32,
  jump: 0.84,
  dance: 1.44,
  jam: 1.6,
}

function Frame({
  children,
  index,
  count,
  duration,
}: {
  children: ReactNode
  index: number
  count: number
  duration: number
}) {
  const animated = count > 1
  // Supported counts: 2, 3, 4, 6, 8 (matching `.oru-frame-N` in globals.css).
  const style = animated
    ? ({
        animationDuration: `${duration}s`,
        animationDelay: `${(index * duration) / count}s`,
      } satisfies CSSProperties)
    : undefined
  return (
    <g
      className={cn(animated && `oru-frame oru-frame-${count}`)}
      style={style}
    >
      {children}
    </g>
  )
}

function ThoughtDot({
  x,
  y,
  opacity = 1,
}: {
  x: number
  y: number
  opacity?: number
}) {
  return <rect x={x} y={y} width="1" height="1" opacity={opacity} />
}

/** Three-row pixel Z used by the sleeping frames. */
function SleepZ({
  x,
  y,
  opacity = 1,
}: {
  x: number
  y: number
  opacity?: number
}) {
  return (
    <g fill="currentColor" opacity={opacity}>
      <rect x={x} y={y} width="3" height="1" />
      <rect x={x + 1} y={y + 1} width="1" height="1" />
      <rect x={x} y={y + 2} width="3" height="1" />
    </g>
  )
}

function Glasses({ glintSide }: { glintSide?: "left" | "right" | null }) {
  return (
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
      {glintSide === "left" && (
        <g fill="#38bdf8">
          <rect x="6" y="5" width="1" height="1" />
        </g>
      )}
      {glintSide === "right" && (
        <g fill="#38bdf8">
          <rect x="10" y="5" width="1" height="1" />
          <rect x="11" y="6" width="1" height="1" opacity="0.7" />
        </g>
      )}
    </g>
  )
}

function Paintbrush({
  dy = 0,
  dx = 0,
  tipColor = "#f59e0b",
  spark,
}: {
  dy?: number
  dx?: number
  tipColor?: string
  spark?: { x: number; y: number; color: string }
}) {
  return (
    <>
      <g transform={`translate(${dx} ${dy})`}>
        <rect x="15" y="5" width="1" height="2" fill="#a1a1aa" />
        <rect x="16" y="4" width="1" height="1" fill="#d4d4d8" />
        <rect x="16" y="3" width="1" height="1" fill="#fbbf24" />
        <rect x="17" y="2" width="1" height="1" fill={tipColor} />
      </g>
      {spark && (
        <rect x={spark.x} y={spark.y} width="1" height="1" fill={spark.color} />
      )}
    </>
  )
}

function Magnifier({ dx = 0, dy = 0 }: { dx?: number; dy?: number }) {
  return (
    <g fill="currentColor" opacity="0.82" transform={`translate(${dx} ${dy})`}>
      <rect x="14" y="1" width="2" height="1" />
      <rect x="13" y="2" width="1" height="2" />
      <rect x="16" y="2" width="1" height="2" />
      <rect x="14" y="4" width="2" height="1" />
      <rect x="17" y="5" width="1" height="1" />
    </g>
  )
}

/** Small pixel eighth note used in the joyful dance and music loops. */
function MusicNote({ x, y, color = "#38bdf8" }: { x: number; y: number; color?: string }) {
  return (
    <g fill={color}>
      <rect x={x} y={y + 2} width="2" height="1" />
      <rect x={x + 1} y={y} width="1" height="3" />
      <rect x={x + 2} y={y} width="1" height="1" />
    </g>
  )
}

/** Double beamed sixteenth-style pixel note for the jamming loop. */
function DoubleNote({ x, y, color = "#f59e0b" }: { x: number; y: number; color?: string }) {
  return (
    <g fill={color}>
      <rect x={x + 1} y={y} width="3" height="1" />
      <rect x={x + 1} y={y + 1} width="1" height="2" />
      <rect x={x + 3} y={y + 1} width="1" height="2" />
      <rect x={x} y={y + 2} width="2" height="1" />
      <rect x={x + 2} y={y + 2} width="2" height="1" />
    </g>
  )
}

/** Small brick Oru is hammering, kept outside the animated frames. */
function BuildBlock() {
  return (
    <g>
      <rect x="14" y="9" width="4" height="1" fill="#7c2d12" />
      <rect x="15" y="8" width="2" height="1" fill="#c2410c" />
    </g>
  )
}

function Hammer({ stage }: { stage: "up" | "mid" | "down" }) {
  if (stage === "up") {
    return (
      <g>
        <rect x="15" y="3" width="1" height="3" fill="#92400e" />
        <rect x="14" y="2" width="3" height="1" fill="#d4d4d8" />
        <rect x="14" y="2" width="1" height="1" fill="#f8fafc" />
      </g>
    )
  }
  if (stage === "mid") {
    return (
      <g>
        <rect x="15" y="4" width="1" height="3" fill="#92400e" />
        <rect x="14" y="5" width="3" height="1" fill="#d4d4d8" />
      </g>
    )
  }
  return (
    <g>
      <rect x="15" y="5" width="1" height="3" fill="#92400e" />
      <rect x="14" y="7" width="3" height="1" fill="#d4d4d8" />
      <rect x="17" y="7" width="1" height="1" fill="#fbbf24" />
      <rect x="17" y="9" width="1" height="1" fill="#f59e0b" />
    </g>
  )
}

function Question({ x, y = 0 }: { x: number; y?: number }) {
  return (
    <g fill="#f59e0b" transform={y !== 0 ? `translate(0 ${y})` : undefined}>
      <rect x={x} y="0" width="2" height="1" />
      <rect x={x + 2} y="1" width="1" height="1" />
      <rect x={x + 1} y="2" width="1" height="1" />
      <rect x={x + 1} y="4" width="1" height="1" />
    </g>
  )
}

/** The hard hat Oru wears while a model is being built. */
function HardHat({ dy = 0 }: { dy?: number }) {
  return (
    <g transform={dy !== 0 ? `translate(0 ${dy})` : undefined}>
      <rect x="5" y="0" width="8" height="2" fill="#f59e0b" />
      <rect x="6" y="0" width="6" height="1" fill="#fde68a" />
      <rect x="3" y="2" width="12" height="1" fill="#fbbf24" />
      <rect x="8" y="1" width="1" height="1" fill="#d97706" />
    </g>
  )
}

export const OruSprite = memo(function OruSprite({
  pose,
  facing = "right",
  accessory = "none",
  animate = true,
  paused = false,
  className,
  style,
}: {
  pose: OruPose
  facing?: OruFacing
  accessory?: OruAccessory
  animate?: boolean
  paused?: boolean
  className?: string
  style?: CSSProperties
}) {
  const uid = useId()
  const maskIds = {
    center: `${uid}-center`,
    left: `${uid}-left`,
    right: `${uid}-right`,
    up: `${uid}-up`,
    down: `${uid}-down`,
    blink: `${uid}-blink`,
    error: `${uid}-error`,
  } satisfies Record<EyeVariant, string>

  const hideHeadgear = pose === "build" || pose === "jam"
  const hideGlasses = pose === "research"

  const body = (
    eye: EyeVariant,
    limbs: LimbProps & { dy?: number } = {}
  ) => {
    const { dy = 0, ...rest } = limbs
    return (
      <>
        <CoreBody
          maskId={maskIds[eye]}
          transform={dy !== 0 ? `translate(0 ${dy})` : undefined}
          {...rest}
        />
        {pose === "jam" && <OruAccessoryLayer accessory="headphones" dy={dy} />}
        <OruAccessoryLayer
          accessory={accessory}
          dy={dy}
          hideHeadgear={hideHeadgear}
          hideGlasses={hideGlasses}
        />
      </>
    )
  }

  let frames: ReactNode[] = []

  switch (pose) {
    case "idle":
      frames = [
        <MoodFrame key="i0">{body("center")}</MoodFrame>,
        <MoodFrame key="i1">{body("center")}</MoodFrame>,
        <MoodFrame key="i2">{body("center")}</MoodFrame>,
        <MoodFrame key="i3">
          {body("center", {
            leftArm: <rect x="3" y="5" width="1" height="2" />,
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
        </MoodFrame>,
      ]
      break

    case "watch":
      frames = [<MoodFrame key="wt0">{body("left")}</MoodFrame>]
      break

    case "walk":
      frames = [
        <MoodFrame key="wk0">
          {body("center", {
            leftArm: <rect x="3" y="7" width="1" height="2" />,
            rightArm: <rect x="14" y="5" width="1" height="2" />,
            feet: (
              <>
                <rect x="4" y="10" width="3" height="1" />
                <rect x="11" y="9" width="2" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="wk1">
          {body("center", {
            dy: -1,
            feet: (
              <>
                <rect x="6" y="10" width="2" height="1" />
                <rect x="10" y="10" width="2" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="wk2">
          {body("center", {
            leftArm: <rect x="3" y="5" width="1" height="2" />,
            rightArm: <rect x="14" y="7" width="1" height="2" />,
            feet: (
              <>
                <rect x="5" y="9" width="2" height="1" />
                <rect x="10" y="10" width="3" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="wk3">
          {body("center", {
            dy: -1,
            feet: (
              <>
                <rect x="6" y="10" width="2" height="1" />
                <rect x="10" y="10" width="2" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
      ]
      break

    case "sit":
      frames = [
        <MoodFrame key="st0">
          {body("center", {
            dy: 1,
            leftArm: <rect x="3" y="6" width="1" height="3" />,
            rightArm: <rect x="14" y="6" width="1" height="3" />,
            feet: (
              <>
                <rect x="2" y="9" width="3" height="1" />
                <rect x="13" y="9" width="3" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="st1">
          {body("center", {
            dy: 1,
            leftArm: <rect x="3" y="6" width="1" height="3" />,
            rightArm: <rect x="14" y="6" width="1" height="3" />,
            feet: (
              <>
                <rect x="2" y="8" width="2" height="1" />
                <rect x="4" y="9" width="1" height="1" />
                <rect x="13" y="9" width="3" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="st2">
          {body("blink", {
            dy: 1,
            leftArm: <rect x="3" y="6" width="1" height="3" />,
            rightArm: <rect x="14" y="6" width="1" height="3" />,
            feet: (
              <>
                <rect x="2" y="9" width="3" height="1" />
                <rect x="13" y="9" width="3" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="st3">
          {body("center", {
            dy: 1,
            leftArm: <rect x="3" y="6" width="1" height="3" />,
            rightArm: <rect x="14" y="6" width="1" height="3" />,
            feet: (
              <>
                <rect x="2" y="9" width="3" height="1" />
                <rect x="13" y="9" width="1" height="1" />
                <rect x="14" y="8" width="2" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
      ]
      break

    case "look":
      frames = [
        <MoodFrame key="lk0">{body("left")}</MoodFrame>,
        <MoodFrame key="lk1">{body("center")}</MoodFrame>,
        <MoodFrame key="lk2">
          {body("right", {
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
        </MoodFrame>,
        <MoodFrame key="lk3">{body("center")}</MoodFrame>,
      ]
      break

    case "stretch":
      frames = [
        <MoodFrame key="sr0">{body("center")}</MoodFrame>,
        <MoodFrame key="sr1">
          {body("up", {
            leftArm: <rect x="3" y="5" width="1" height="2" />,
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
        </MoodFrame>,
        <MoodFrame key="sr2">
          {body("up", {
            dy: -1,
            leftArm: (
              <>
                <rect x="3" y="3" width="1" height="3" />
                <rect x="3" y="2" width="1" height="1" />
              </>
            ),
            rightArm: (
              <>
                <rect x="14" y="3" width="1" height="3" />
                <rect x="14" y="2" width="1" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="sr3">
          {body("blink", {
            dy: -1,
            leftArm: (
              <>
                <rect x="3" y="3" width="1" height="3" />
                <rect x="3" y="2" width="1" height="1" />
              </>
            ),
            rightArm: (
              <>
                <rect x="14" y="3" width="1" height="3" />
                <rect x="14" y="2" width="1" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="sr4">
          {body("blink", {
            leftArm: <rect x="2" y="6" width="2" height="1" />,
            rightArm: <rect x="14" y="6" width="2" height="1" />,
          })}
        </MoodFrame>,
        <MoodFrame key="sr5">{body("center")}</MoodFrame>,
      ]
      break

    case "think":
      frames = [
        <MoodFrame key="t0">
          {body("up", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <ThoughtDot x={14} y={2} opacity={0.45} />
        </MoodFrame>,
        <MoodFrame key="t1">
          {body("up", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <ThoughtDot x={14} y={2} opacity={0.6} />
          <ThoughtDot x={16} y={1} opacity={0.75} />
        </MoodFrame>,
        <MoodFrame key="t2">
          {body("center", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <ThoughtDot x={14} y={2} opacity={0.55} />
          <ThoughtDot x={16} y={1} opacity={0.8} />
          <ThoughtDot x={17} y={2} opacity={0.95} />
        </MoodFrame>,
        <MoodFrame key="t3">
          {body("up", {
            leftArm: <rect x="3" y="5" width="1" height="2" />,
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <ThoughtDot x={16} y={1} opacity={0.5} />
          <ThoughtDot x={17} y={2} opacity={0.65} />
        </MoodFrame>,
      ]
      break

    case "work":
      frames = [
        <MoodFrame key="w0">
          {body("down", {
            leftArm: <rect x="3" y="7" width="1" height="2" />,
            rightArm: (
              <>
                <rect x="14" y="5" width="1" height="2" />
                <rect x="15" y="5" width="1" height="1" />
              </>
            ),
            feet: (
              <>
                <rect x="4" y="10" width="3" height="1" />
                <rect x="11" y="9" width="2" height="1" />
              </>
            ),
          })}
          <ThoughtDot x={16} y={3} opacity={0.75} />
        </MoodFrame>,
        <MoodFrame key="w1">
          {body("center", {
            leftArm: (
              <>
                <rect x="3" y="5" width="1" height="2" />
                <rect x="2" y="5" width="1" height="1" />
              </>
            ),
            rightArm: <rect x="14" y="7" width="1" height="2" />,
            feet: (
              <>
                <rect x="5" y="9" width="2" height="1" />
                <rect x="10" y="10" width="3" height="1" />
              </>
            ),
          })}
          <ThoughtDot x={17} y={2} opacity={0.85} />
        </MoodFrame>,
        <MoodFrame key="w2">
          {body("down", {
            leftArm: <rect x="3" y="5" width="1" height="2" />,
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
          <ThoughtDot x={15} y={1} opacity={0.55} />
        </MoodFrame>,
        <MoodFrame key="w3">{body("center")}</MoodFrame>,
      ]
      break

    case "build":
      frames = [
        <MoodFrame key="b0">
          {body("down", {
            rightArm: <rect x="14" y="4" width="1" height="3" />,
          })}
          <HardHat />
          <Hammer stage="up" />
        </MoodFrame>,
        <MoodFrame key="b1">
          {body("down", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <HardHat />
          <Hammer stage="mid" />
        </MoodFrame>,
        <MoodFrame key="b2">
          {body("down", {
            dy: 1,
            rightArm: <rect x="14" y="6" width="1" height="2" />,
          })}
          <HardHat dy={1} />
          <Hammer stage="down" />
        </MoodFrame>,
        <MoodFrame key="b3">
          {body("center", {
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
          <HardHat />
          <Hammer stage="up" />
        </MoodFrame>,
      ]
      break

    case "search":
      frames = [
        <MoodFrame key="s0">
          {body("left", {
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
          <Magnifier dx={0} dy={0} />
        </MoodFrame>,
        <MoodFrame key="s1">
          {body("down", {
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
          <Magnifier dx={0} dy={1} />
        </MoodFrame>,
        <MoodFrame key="s2">
          {body("right", {
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
          <Magnifier dx={1} dy={0} />
        </MoodFrame>,
        <MoodFrame key="s3">
          {body("center", {
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
          <Magnifier dx={0} dy={1} />
        </MoodFrame>,
      ]
      break

    case "research":
      frames = [
        <MoodFrame key="r0">
          {body("left", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <Glasses glintSide="left" />
        </MoodFrame>,
        <MoodFrame key="r1">
          {body("down", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <Glasses glintSide={null} />
        </MoodFrame>,
        <MoodFrame key="r2">
          {body("right", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <Glasses glintSide="right" />
        </MoodFrame>,
        <MoodFrame key="r3">
          {body("down", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <Glasses glintSide={null} />
        </MoodFrame>,
      ]
      break

    case "paint":
      frames = [
        <MoodFrame key="p0">
          {body("right", {
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
          <Paintbrush dx={0} dy={1} tipColor="#f59e0b" />
        </MoodFrame>,
        <MoodFrame key="p1">
          {body("right", {
            rightArm: <rect x="14" y="4" width="1" height="2" />,
          })}
          <Paintbrush
            dx={0}
            dy={-1}
            tipColor="#38bdf8"
            spark={{ x: 17, y: 0, color: "#38bdf8" }}
          />
        </MoodFrame>,
        <MoodFrame key="p2">
          {body("up", {
            rightArm: <rect x="14" y="4" width="1" height="2" />,
          })}
          <Paintbrush
            dx={-1}
            dy={0}
            tipColor="#f43f5e"
            spark={{ x: 17, y: 1, color: "#f43f5e" }}
          />
        </MoodFrame>,
        <MoodFrame key="p3">
          {body("right", {
            rightArm: <rect x="14" y="4" width="1" height="2" />,
          })}
          <Paintbrush
            dx={0}
            dy={0}
            tipColor="#fbbf24"
            spark={{ x: 15, y: 1, color: "#fbbf24" }}
          />
        </MoodFrame>,
      ]
      break

    case "sleep":
      frames = [
        <g key="z0" opacity="0.82">
          {body("blink", { dy: 1 })}
          <SleepZ x={15} y={2} opacity={0.45} />
        </g>,
        <g key="z1" opacity="0.85">
          {body("blink", {
            dy: 1,
            leftArm: <rect x="3" y="7" width="1" height="1" />,
            rightArm: <rect x="14" y="7" width="1" height="1" />,
          })}
          <SleepZ x={15} y={1} opacity={0.65} />
          <SleepZ x={14} y={4} opacity={0.3} />
        </g>,
        <g key="z2" opacity="0.85">
          {body("blink", {
            dy: 1,
            leftArm: <rect x="3" y="7" width="1" height="1" />,
            rightArm: <rect x="14" y="7" width="1" height="1" />,
          })}
          <SleepZ x={16} y={0} opacity={0.85} />
          <SleepZ x={14} y={3} opacity={0.45} />
        </g>,
        <g key="z3" opacity="0.82">
          {body("blink", { dy: 1 })}
          <SleepZ x={16} y={-1} opacity={0.9} />
          <SleepZ x={14} y={2} opacity={0.55} />
        </g>,
      ]
      break

    case "error":
      frames = [
        <MoodFrame key="e0">
          {body("error")}
          <Question x={15} y={0} />
        </MoodFrame>,
        <MoodFrame key="e1">
          {body("error", {
            rightArm: <rect x="14" y="4" width="1" height="3" />,
          })}
          <Question x={16} y={-1} />
        </MoodFrame>,
        <MoodFrame key="e2">
          {body("left", {
            rightArm: <rect x="14" y="4" width="1" height="3" />,
          })}
          <Question x={16} y={0} />
        </MoodFrame>,
        <MoodFrame key="e3">
          {body("error")}
          <Question x={15} y={-1} />
        </MoodFrame>,
      ]
      break

    case "wave":
      frames = [
        <MoodFrame key="v0">
          {body("center", {
            rightArm: (
              <>
                <rect x="14" y="5" width="1" height="2" />
                <rect x="15" y="4" width="1" height="2" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="v1">
          {body("center", {
            rightArm: (
              <>
                <rect x="14" y="5" width="1" height="2" />
                <rect x="15" y="3" width="1" height="2" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="v2">
          {body("up", {
            rightArm: (
              <>
                <rect x="14" y="4" width="1" height="2" />
                <rect x="16" y="2" width="1" height="2" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="v3">
          {body("blink", {
            rightArm: (
              <>
                <rect x="14" y="5" width="1" height="2" />
                <rect x="15" y="3" width="1" height="2" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="v4">
          {body("up", {
            rightArm: (
              <>
                <rect x="14" y="4" width="1" height="2" />
                <rect x="16" y="2" width="1" height="2" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="v5">
          {body("center", {
            rightArm: (
              <>
                <rect x="14" y="5" width="1" height="2" />
                <rect x="15" y="4" width="1" height="2" />
              </>
            ),
          })}
        </MoodFrame>,
      ]
      break

    case "jump":
      frames = [
        <MoodFrame key="j0">
          {body("up", {
            dy: 1,
            leftArm: <rect x="2" y="6" width="2" height="1" />,
            rightArm: <rect x="14" y="6" width="2" height="1" />,
            feet: (
              <>
                <rect x="4" y="9" width="3" height="1" />
                <rect x="11" y="9" width="3" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="j1">
          {body("up", {
            dy: -1,
            leftArm: <rect x="3" y="4" width="1" height="2" />,
            rightArm: <rect x="14" y="4" width="1" height="2" />,
          })}
        </MoodFrame>,
        <MoodFrame key="j2">
          {body("up", {
            dy: -3,
            leftArm: <rect x="3" y="3" width="1" height="2" />,
            rightArm: <rect x="14" y="3" width="1" height="2" />,
            feet: (
              <>
                <rect x="5" y="9" width="2" height="1" />
                <rect x="11" y="9" width="2" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="j3">
          {body("center", {
            dy: -2,
            leftArm: <rect x="3" y="4" width="1" height="2" />,
            rightArm: <rect x="14" y="4" width="1" height="2" />,
            feet: (
              <>
                <rect x="5" y="10" width="2" height="1" />
                <rect x="11" y="10" width="2" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="j4">
          {body("blink", {
            dy: 1,
            leftArm: <rect x="2" y="6" width="2" height="1" />,
            rightArm: <rect x="14" y="6" width="2" height="1" />,
            feet: (
              <>
                <rect x="4" y="9" width="3" height="1" />
                <rect x="11" y="9" width="3" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        <MoodFrame key="j5">{body("center")}</MoodFrame>,
      ]
      break

    case "dance":
      frames = [
        // Beat 1: crouch bounce
        <MoodFrame key="d0">
          {body("center", {
            dy: 1,
            leftArm: <rect x="2" y="6" width="2" height="1" />,
            rightArm: <rect x="14" y="6" width="2" height="1" />,
          })}
        </MoodFrame>,
        // Beat 2: pump left arm up, tap left foot
        <MoodFrame key="d1">
          {body("left", {
            leftArm: (
              <>
                <rect x="2" y="4" width="1" height="2" />
                <rect x="3" y="5" width="1" height="2" />
              </>
            ),
            rightArm: <rect x="14" y="7" width="1" height="2" />,
            feet: (
              <>
                <rect x="4" y="9" width="3" height="1" />
                <rect x="10" y="10" width="3" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        // Beat 3: center bounce + note
        <MoodFrame key="d2">
          {body("blink", {
            dy: 1,
            leftArm: <rect x="2" y="6" width="2" height="1" />,
            rightArm: <rect x="14" y="6" width="2" height="1" />,
          })}
          <MusicNote x={15} y={0} color="#38bdf8" />
        </MoodFrame>,
        // Beat 4: pump right arm up, tap right foot
        <MoodFrame key="d3">
          {body("right", {
            leftArm: <rect x="3" y="7" width="1" height="2" />,
            rightArm: (
              <>
                <rect x="14" y="5" width="1" height="2" />
                <rect x="15" y="4" width="1" height="2" />
              </>
            ),
            feet: (
              <>
                <rect x="5" y="10" width="3" height="1" />
                <rect x="11" y="9" width="3" height="1" />
              </>
            ),
          })}
        </MoodFrame>,
        // Beat 5: cheerful hop both arms raised!
        <MoodFrame key="d4">
          {body("up", {
            dy: -2,
            leftArm: (
              <>
                <rect x="3" y="3" width="1" height="3" />
                <rect x="2" y="2" width="1" height="2" />
              </>
            ),
            rightArm: (
              <>
                <rect x="14" y="3" width="1" height="3" />
                <rect x="15" y="2" width="1" height="2" />
              </>
            ),
          })}
          <MusicNote x={0} y={1} color="#f59e0b" />
        </MoodFrame>,
        // Beat 6: bounce landing
        <MoodFrame key="d5">
          {body("blink", {
            dy: 1,
            leftArm: <rect x="2" y="6" width="2" height="1" />,
            rightArm: <rect x="14" y="6" width="2" height="1" />,
          })}
        </MoodFrame>,
        // Beat 7: shimmy step with high sparkle note
        <MoodFrame key="d6">
          {body("up", {
            leftArm: <rect x="2" y="5" width="2" height="1" />,
            rightArm: <rect x="14" y="5" width="2" height="1" />,
            feet: (
              <>
                <rect x="4" y="10" width="3" height="1" />
                <rect x="11" y="10" width="3" height="1" />
              </>
            ),
          })}
          <MusicNote x={15} y={-1} color="#10b981" />
        </MoodFrame>,
        // Beat 8: clean finish beat
        <MoodFrame key="d7">{body("center")}</MoodFrame>,
      ]
      break

    case "jam":
      frames = [
        // Beat 1: head nod down on bass hit + left note pops in
        <MoodFrame key="jm0">
          {body("blink", {
            dy: 1,
            leftArm: <rect x="2" y="6" width="2" height="1" />,
            rightArm: <rect x="14" y="5" width="1" height="2" />,
            feet: (
              <>
                <rect x="4" y="9" width="3" height="1" />
                <rect x="10" y="10" width="3" height="1" />
              </>
            ),
          })}
          <MusicNote x={-3} y={2} color="#38bdf8" />
        </MoodFrame>,
        // Beat 2: upright groove + right note floats up
        <MoodFrame key="jm1">
          {body("right", {
            leftArm: <rect x="2" y="4" width="1" height="2" />,
            rightArm: <rect x="14" y="6" width="1" height="2" />,
            feet: (
              <>
                <rect x="5" y="10" width="3" height="1" />
                <rect x="11" y="9" width="3" height="1" />
              </>
            ),
          })}
          <MusicNote x={-3} y={0} color="#38bdf8" />
          <DoubleNote x={15} y={1} color="#f59e0b" />
        </MoodFrame>,
        // Beat 3: head nod down + headphones bounce
        <MoodFrame key="jm2">
          {body("blink", {
            dy: 1,
            leftArm: <rect x="2" y="5" width="2" height="1" />,
            rightArm: <rect x="14" y="5" width="2" height="1" />,
          })}
          <DoubleNote x={15} y={-1} color="#f59e0b" />
        </MoodFrame>,
        // Beat 4: lean left & groove arm up
        <MoodFrame key="jm3">
          {body("left", {
            leftArm: <rect x="3" y="6" width="1" height="2" />,
            rightArm: <rect x="15" y="4" width="1" height="2" />,
            feet: (
              <>
                <rect x="4" y="9" width="3" height="1" />
                <rect x="10" y="10" width="3" height="1" />
              </>
            ),
          })}
          <MusicNote x={0} y={-2} color="#8b5cf6" />
          <MusicNote x={15} y={1} color="#10b981" />
        </MoodFrame>,
        // Beat 5: upbeat peak hop with both hands jamming!
        <MoodFrame key="jm4">
          {body("up", {
            dy: -1,
            leftArm: <rect x="2" y="4" width="2" height="1" />,
            rightArm: <rect x="14" y="4" width="2" height="1" />,
          })}
          <DoubleNote x={-3} y={-1} color="#f43f5e" />
          <MusicNote x={16} y={-2} color="#38bdf8" />
        </MoodFrame>,
        // Beat 6: deep groove head nod
        <MoodFrame key="jm5">
          {body("blink", {
            dy: 1,
            leftArm: <rect x="2" y="6" width="2" height="1" />,
            rightArm: <rect x="14" y="6" width="2" height="1" />,
            feet: (
              <>
                <rect x="5" y="10" width="3" height="1" />
                <rect x="11" y="9" width="3" height="1" />
              </>
            ),
          })}
          <DoubleNote x={-2} y={-2} color="#f43f5e" />
        </MoodFrame>,
        // Beat 7: sway right with high note
        <MoodFrame key="jm6">
          {body("right", {
            leftArm: <rect x="3" y="5" width="1" height="2" />,
            rightArm: <rect x="14" y="4" width="1" height="2" />,
          })}
          <DoubleNote x={15} y={-2} color="#10b981" />
        </MoodFrame>,
        // Beat 8: happy cool settle beat
        <MoodFrame key="jm7">
          {body("center")}
          <MusicNote x={15} y={0} color="#f59e0b" />
        </MoodFrame>,
      ]
      break
  }

  const duration = POSE_DURATION[pose] ?? 1
  const count = frames.length
  const blink =
    animate && (pose === "idle" || pose === "watch" || pose === "look")

  return (
    <span
      className={cn("oru-sprite block select-none", className)}
      style={style}
      data-pose={pose}
      data-animate={animate ? "true" : "false"}
      data-paused={paused ? "true" : "false"}
      aria-hidden="true"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 18 11"
        shapeRendering="crispEdges"
        className="size-full overflow-visible"
        style={
          facing === "left"
            ? { transform: "scaleX(-1)", transformOrigin: "center" }
            : undefined
        }
      >
        <defs>
          {(Object.keys(EYE_CUTOUTS) as EyeVariant[]).map((eye) => (
            <mask
              id={maskIds[eye]}
              key={eye}
              maskUnits="userSpaceOnUse"
              x="-6"
              y="-6"
              width="30"
              height="24"
            >
              <rect x="-6" y="-6" width="30" height="24" fill="white" />
              {EYE_CUTOUTS[eye]}
            </mask>
          ))}
        </defs>

        <g fill="currentColor">
          {frames.map((frame, index) => (
            <Frame
              key={index}
              index={index}
              count={count}
              duration={duration}
            >
              {frame}
            </Frame>
          ))}
        </g>

        {pose === "build" && <BuildBlock />}

        {blink && (
          <g fill="currentColor" className="orlon-mascot-eyelids">
            <rect x="6" y="5" width="2" height="1" />
            <rect x="10" y="5" width="2" height="1" />
          </g>
        )}
      </svg>
    </span>
  )
})

/** Frames with an accessory keep the accessory outside the body mask. */
function MoodFrame({ children }: { children: ReactNode }) {
  return <>{children}</>
}
