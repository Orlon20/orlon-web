"use client"

import { cn } from "@/lib/utils"
import { memo, useId, type CSSProperties, type ReactNode } from "react"

/**
 * Oru's animated sprite.
 *
 * The mascot is drawn on the same 18x14 pixel grid as OrlonMascot, cropped to
 * the 18x11 rows he occupies. Every pose is a real set of pixel frames; CSS
 * only steps between them, so limbs never squash, scale or blur. Gestures
 * that used to be separate moods (thought dots, glasses, paintbrush, Zs) are
 * kept here so the companion reads as the same character everywhere.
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
  walk: 0.48,
  look: 2.4,
  stretch: 2.4,
  think: 2.1,
  work: 0.9,
  build: 0.9,
  search: 1.2,
  research: 1.6,
  paint: 0.8,
  sleep: 3.6,
  error: 1.6,
  wave: 1.2,
  jump: 0.8,
  dance: 1.6,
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
  // The count picks the matching `oru-frame-N` step in globals.css. New frame
  // counts need a rule there or the loop will stay on frame one.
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

function Glasses({ glint }: { glint: boolean }) {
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
      {glint && (
        <g fill="#38bdf8">
          <rect x="6" y="5" width="1" height="1" />
          <rect x="10" y="5" width="1" height="1" />
        </g>
      )}
    </g>
  )
}

function Paintbrush({ dy = 0 }: { dy?: number }) {
  return (
    <g transform={`translate(0 ${dy})`}>
      <rect x="15" y="5" width="1" height="2" fill="#a1a1aa" />
      <rect x="16" y="4" width="1" height="1" fill="#d4d4d8" />
      <rect x="16" y="3" width="1" height="1" fill="#fbbf24" />
      <rect x="17" y="2" width="1" height="1" fill="#f59e0b" />
    </g>
  )
}

function Magnifier({ dy = 0 }: { dy?: number }) {
  return (
    <g fill="currentColor" opacity="0.8" transform={`translate(0 ${dy})`}>
      <rect x="14" y="1" width="2" height="1" />
      <rect x="13" y="2" width="1" height="2" />
      <rect x="16" y="2" width="1" height="2" />
      <rect x="14" y="4" width="2" height="1" />
      <rect x="17" y="5" width="1" height="1" />
    </g>
  )
}

/** The hard hat Oru wears while a model is being built. */
function HardHat() {
  return (
    <g>
      {/* Crown, highlight, then the brim over the ears. */}
      <rect x="5" y="0" width="8" height="2" fill="#f59e0b" />
      <rect x="6" y="0" width="6" height="1" fill="#fde68a" />
      <rect x="3" y="2" width="12" height="1" fill="#fbbf24" />
      <rect x="8" y="1" width="1" height="1" fill="#d97706" />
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
      {/* Impact spark. */}
      <rect x="17" y="7" width="1" height="1" fill="#fbbf24" />
      <rect x="17" y="9" width="1" height="1" fill="#f59e0b" />
    </g>
  )
}

function Question({ x }: { x: number }) {
  return (
    <g fill="#f59e0b">
      <rect x={x} y="0" width="2" height="1" />
      <rect x={x + 2} y="1" width="1" height="1" />
      <rect x={x + 1} y="2" width="1" height="1" />
      <rect x={x + 1} y="4" width="1" height="1" />
    </g>
  )
}

export const OruSprite = memo(function OruSprite({
  pose,
  facing = "right",
  animate = true,
  paused = false,
  className,
}: {
  pose: OruPose
  facing?: OruFacing
  animate?: boolean
  paused?: boolean
  className?: string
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

  const body = (eye: EyeVariant, limbs: LimbProps & { transform?: string } = {}) => (
    <CoreBody maskId={maskIds[eye]} {...limbs} />
  )

  let frames: ReactNode[] = []
  let duration = 0

  switch (pose) {
    case "idle":
      frames = [body("center")]
      break

    case "watch":
      frames = [body("left")]
      break

    case "walk":
      frames = [
        body("center", {
          leftArm: <rect x="3" y="7" width="1" height="2" />,
          rightArm: <rect x="14" y="5" width="1" height="2" />,
          feet: (
            <>
              <rect x="4" y="10" width="3" height="1" />
              <rect x="11" y="9" width="2" height="1" />
            </>
          ),
        }),
        body("center"),
        body("center", {
          leftArm: <rect x="3" y="5" width="1" height="2" />,
          rightArm: <rect x="14" y="7" width="1" height="2" />,
          feet: (
            <>
              <rect x="5" y="9" width="2" height="1" />
              <rect x="10" y="10" width="3" height="1" />
            </>
          ),
        }),
        body("center"),
      ]
      break

    case "sit":
      frames = [
        body("center", {
          transform: "translate(0 1)",
          leftArm: <rect x="3" y="6" width="1" height="3" />,
          rightArm: <rect x="14" y="6" width="1" height="3" />,
          feet: (
            <>
              <rect x="2" y="9" width="3" height="1" />
              <rect x="13" y="9" width="3" height="1" />
            </>
          ),
        }),
      ]
      break

    case "look":
      frames = [
        body("left"),
        body("center"),
        body("right"),
        body("center"),
      ]
      break

    case "stretch":
      frames = [
        body("center"),
        body("up", {
          leftArm: <rect x="3" y="5" width="1" height="2" />,
          rightArm: <rect x="14" y="5" width="1" height="2" />,
        }),
        body("up", {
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
        }),
        body("blink", {
          leftArm: <rect x="2" y="6" width="2" height="1" />,
          rightArm: <rect x="14" y="6" width="2" height="1" />,
        }),
      ]
      break

    case "think":
      frames = [
        body("up", {
          rightArm: <rect x="14" y="5" width="1" height="3" />,
        }),
        <MoodFrame key="t1">
          {body("center", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <ThoughtDot x={14} y={2} opacity={0.55} />
          <ThoughtDot x={16} y={1} opacity={0.7} />
        </MoodFrame>,
        <MoodFrame key="t2">
          {body("up", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <ThoughtDot x={14} y={2} opacity={0.55} />
          <ThoughtDot x={16} y={1} opacity={0.75} />
          <ThoughtDot x={17} y={2} opacity={0.9} />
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
          <ThoughtDot x={16} y={3} opacity={0.6} />
        </MoodFrame>,
        <MoodFrame key="w1">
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
          <ThoughtDot x={17} y={2} opacity={0.65} />
        </MoodFrame>,
        body("down"),
        body("center"),
      ]
      break

    case "build":
      frames = [
        <MoodFrame key="b0">
          {body("down", {
            rightArm: <rect x="14" y="4" width="1" height="3" />,
          })}
          <Hammer stage="up" />
        </MoodFrame>,
        <MoodFrame key="b1">
          {body("down", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <Hammer stage="mid" />
        </MoodFrame>,
        <MoodFrame key="b2">
          {body("down", {
            rightArm: <rect x="14" y="6" width="1" height="2" />,
          })}
          <Hammer stage="down" />
        </MoodFrame>,
        <MoodFrame key="b3">
          {body("center", {
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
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
          <Magnifier dy={0} />
        </MoodFrame>,
        <MoodFrame key="s1">
          {body("center", {
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
          <Magnifier dy={1} />
        </MoodFrame>,
        <MoodFrame key="s2">
          {body("right", {
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
          <Magnifier dy={0} />
        </MoodFrame>,
        <MoodFrame key="s3">
          {body("center", {
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
          <Magnifier dy={1} />
        </MoodFrame>,
      ]
      break

    case "research":
      frames = [
        <MoodFrame key="r0">
          {body("down", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <Glasses glint />
        </MoodFrame>,
        <MoodFrame key="r1">
          {body("down", {
            rightArm: <rect x="14" y="5" width="1" height="3" />,
          })}
          <Glasses glint={false} />
        </MoodFrame>,
      ]
      break

    case "paint":
      frames = [
        <MoodFrame key="p0">
          {body("right", {
            rightArm: <rect x="14" y="4" width="1" height="2" />,
          })}
          <Paintbrush dy={0} />
        </MoodFrame>,
        <MoodFrame key="p1">
          {body("right", {
            rightArm: <rect x="14" y="4" width="1" height="2" />,
          })}
          <Paintbrush dy={-1} />
        </MoodFrame>,
      ]
      break

    case "sleep":
      frames = [
        <g key="z0" opacity="0.8">
          {body("blink", { transform: "translate(0 1)" })}
          <SleepZ x={15} y={2} opacity={0.4} />
        </g>,
        <g key="z1" opacity="0.8">
          {body("blink", { transform: "translate(0 1)" })}
          <SleepZ x={15} y={1} opacity={0.6} />
          <SleepZ x={14} y={4} opacity={0.3} />
        </g>,
        <g key="z2" opacity="0.8">
          {body("blink", { transform: "translate(0 1)" })}
          <SleepZ x={16} y={0} opacity={0.8} />
          <SleepZ x={14} y={3} opacity={0.45} />
        </g>,
        <g key="z3" opacity="0.8">
          {body("blink", { transform: "translate(0 1)" })}
          <SleepZ x={16} y={-1} opacity={0.9} />
          <SleepZ x={14} y={2} opacity={0.55} />
        </g>,
      ]
      break

    case "error":
      frames = [
        <MoodFrame key="e0">
          {body("error")}
          <Question x={15} />
        </MoodFrame>,
        <MoodFrame key="e1">
          {body("error")}
          <Question x={16} />
        </MoodFrame>,
      ]
      break

    case "wave":
      frames = [
        <MoodFrame key="v0">
          {body("center", {
            rightArm: (
              <>
                <rect x="14" y="4" width="1" height="3" />
                <rect x="15" y="4" width="1" height="1" />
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
        body("up", {
          transform: "translate(0 1)",
          leftArm: <rect x="2" y="6" width="2" height="1" />,
          rightArm: <rect x="14" y="6" width="2" height="1" />,
          feet: (
            <>
              <rect x="4" y="9" width="3" height="1" />
              <rect x="11" y="9" width="3" height="1" />
            </>
          ),
        }),
        body("up", {
          transform: "translate(0 -1)",
          leftArm: <rect x="3" y="4" width="1" height="2" />,
          rightArm: <rect x="14" y="4" width="1" height="2" />,
        }),
        body("up", {
          transform: "translate(0 -3)",
          leftArm: <rect x="3" y="3" width="1" height="2" />,
          rightArm: <rect x="14" y="3" width="1" height="2" />,
          feet: (
            <>
              <rect x="5" y="9" width="2" height="1" />
              <rect x="11" y="9" width="2" height="1" />
            </>
          ),
        }),
        body("blink", {
          transform: "translate(0 1)",
          leftArm: <rect x="2" y="6" width="2" height="1" />,
          rightArm: <rect x="14" y="6" width="2" height="1" />,
          feet: (
            <>
              <rect x="4" y="9" width="3" height="1" />
              <rect x="11" y="9" width="3" height="1" />
            </>
          ),
        }),
      ]
      break

    case "dance": {
      const spin = (armY: number, transform?: string) =>
        body("center", {
          transform,
          leftArm: <rect x="2" y={armY} width="2" height="1" />,
          rightArm: <rect x="14" y={armY} width="2" height="1" />,
          feet: (
            <>
              <rect x="4" y="10" width="3" height="1" />
              <rect x="11" y="10" width="3" height="1" />
            </>
          ),
        })
      frames = [
        spin(6),
        spin(6, "translate(0 -1) rotate(90 9 6)"),
        spin(6, "translate(0 -1) rotate(180 9 6)"),
        spin(6, "translate(0 -1) rotate(270 9 6)"),
        spin(5),
        spin(5, "translate(0 -1) rotate(90 9 6)"),
        spin(5, "translate(0 -1) rotate(180 9 6)"),
        spin(5, "translate(0 -1) rotate(270 9 6)"),
      ]
      break
    }
  }

  duration = POSE_DURATION[pose] ?? 1
  const count = frames.length
  const blink = animate && (pose === "idle" || pose === "watch")

  return (
    <span
      className={cn("oru-sprite block select-none", className)}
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

        {pose === "build" && (
          <>
            <BuildBlock />
            <HardHat />
          </>
        )}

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
