import { memo, useId, type CSSProperties, type ReactNode } from "react"
import type { OruAccessory, OruFacing, OruPose, OruTint } from "../../shared/types"

export const ORU_TINT_SWATCHES: Record<OruTint, string> = {
  auto: "#e4e4e7",
  sky: "#38bdf8",
  emerald: "#10b981",
  amber: "#f59e0b",
  violet: "#a78bfa",
  rose: "#fb7185",
}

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

function OruHardHat({ dy = 0 }: { dy?: number }) {
  return (
    <g transform={dy !== 0 ? `translate(0 ${dy})` : undefined}>
      <rect x="5" y="0" width="8" height="2" fill="#f59e0b" />
      <rect x="6" y="0" width="6" height="1" fill="#fde68a" />
      <rect x="3" y="2" width="12" height="1" fill="#fbbf24" />
      <rect x="8" y="1" width="1" height="1" fill="#d97706" />
    </g>
  )
}

function OruAccessoryLayer({
  accessory,
  dy = 0,
  hideHeadgear = false,
  hideGlasses = false,
}: {
  accessory?: OruAccessory
  dy?: number
  hideHeadgear?: boolean
  hideGlasses?: boolean
}) {
  if (!accessory || accessory === "none") return null
  if (accessory === "glasses" && hideGlasses) return null
  if (accessory !== "glasses" && hideHeadgear) return null
  const transform = dy !== 0 ? `translate(0 ${dy})` : undefined

  switch (accessory) {
    case "cap":
      return (
        <g transform={transform}>
          <rect x="5" y="1" width="8" height="2" fill="#2563eb" />
          <rect x="6" y="1" width="5" height="1" fill="#60a5fa" />
          <rect x="4" y="3" width="11" height="1" fill="#1d4ed8" />
          <rect x="14" y="3" width="2" height="1" fill="#3b82f6" />
        </g>
      )
    case "headphones":
      return (
        <g transform={transform}>
          <rect x="5" y="1" width="8" height="1" fill="#52525b" />
          <rect x="6" y="1" width="6" height="1" fill="#a1a1aa" />
          <rect x="4" y="2" width="1" height="2" fill="#52525b" />
          <rect x="13" y="2" width="1" height="2" fill="#52525b" />
          <rect x="3" y="4" width="1" height="3" fill="#0ea5e9" />
          <rect x="14" y="4" width="1" height="3" fill="#0ea5e9" />
        </g>
      )
    case "glasses":
      return (
        <g transform={transform}>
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
          <g fill="#38bdf8" opacity="0.85">
            <rect x="6" y="5" width="1" height="1" />
            <rect x="10" y="5" width="1" height="1" />
          </g>
        </g>
      )
    case "crown":
      return (
        <g transform={transform}>
          <rect x="8" y="0" width="2" height="2" fill="#fde047" />
          <rect x="5" y="1" width="2" height="1" fill="#fbbf24" />
          <rect x="11" y="1" width="2" height="1" fill="#fbbf24" />
          <rect x="5" y="2" width="8" height="1" fill="#f59e0b" />
          <rect x="8" y="2" width="2" height="1" fill="#0ea5e9" />
        </g>
      )
    case "hardhat":
      return <OruHardHat dy={dy} />
    case "santa":
      return (
        <g transform={transform}>
          <rect x="10" y="0" width="3" height="1" fill="#b91c1c" />
          <rect x="7" y="1" width="6" height="1" fill="#dc2626" />
          <rect x="5" y="2" width="9" height="1" fill="#dc2626" />
          <rect x="13" y="0" width="1" height="1" fill="#b91c1c" />
          <rect x="14" y="0" width="2" height="2" fill="#f8fafc" />
          <rect x="4" y="3" width="11" height="1" fill="#e2e8f0" />
        </g>
      )
    default:
      return null
  }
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

function CoreBody({
  maskId,
  transform,
  leftArm = REST_LEFT_ARM,
  rightArm = REST_RIGHT_ARM,
  feet = REST_FEET,
}: LimbProps & { maskId: string; transform?: string }) {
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
  think: 1.8,
  work: 0.8,
  build: 0.88,
  search: 1.05,
  research: 1.6,
  paint: 0.96,
  sleep: 3.4,
  error: 1.6,
  wave: 1.2,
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
  const style = animated
    ? ({
        animationDuration: `${duration}s`,
        animationDelay: `${(index * duration) / count}s`,
      } satisfies CSSProperties)
    : undefined
  return (
    <g className={animated ? `oru-frame oru-frame-${count}` : "oru-frame"} style={style}>
      {children}
    </g>
  )
}

function Magnifier({ dx = 0, dy = 0 }: { dx?: number; dy?: number }) {
  return (
    <g fill="#38bdf8" opacity="0.95" transform={`translate(${dx} ${dy})`}>
      <rect x="14" y="1" width="2" height="1" />
      <rect x="13" y="2" width="1" height="2" />
      <rect x="16" y="2" width="1" height="2" />
      <rect x="14" y="4" width="2" height="1" />
      <rect x="17" y="5" width="1" height="1" />
    </g>
  )
}

function MusicNote({ x, y, color = "#38bdf8" }: { x: number; y: number; color?: string }) {
  return (
    <g fill={color}>
      <rect x={x} y={y + 2} width="2" height="1" />
      <rect x={x + 1} y={y} width="1" height="3" />
      <rect x={x + 2} y={y} width="1" height="1" />
    </g>
  )
}

function Hammer({ stage }: { stage: "up" | "mid" | "down" }) {
  if (stage === "up") {
    return (
      <g>
        <rect x="15" y="3" width="1" height="3" fill="#92400e" />
        <rect x="14" y="2" width="3" height="1" fill="#d4d4d8" />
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
    </g>
  )
}

function Paintbrush({ dy = 0, tipColor = "#38bdf8" }: { dy?: number; tipColor?: string }) {
  return (
    <g transform={`translate(0 ${dy})`}>
      <rect x="15" y="5" width="1" height="2" fill="#a1a1aa" />
      <rect x="16" y="4" width="1" height="1" fill="#d4d4d8" />
      <rect x="16" y="3" width="1" height="1" fill="#fbbf24" />
      <rect x="17" y="2" width="1" height="1" fill={tipColor} />
    </g>
  )
}

export const OruSprite = memo(function OruSprite({
  pose,
  facing = "right",
  accessory = "none",
  tint = "sky",
  animate = true,
  className,
}: {
  pose: OruPose
  facing?: OruFacing
  accessory?: OruAccessory
  tint?: OruTint
  animate?: boolean
  className?: string
}) {
  const uid = useId()
  const maskIds: Record<EyeVariant, string> = {
    center: `${uid}-c`,
    left: `${uid}-l`,
    right: `${uid}-r`,
    up: `${uid}-u`,
    down: `${uid}-d`,
    blink: `${uid}-b`,
    error: `${uid}-e`,
  }

  const hideHeadgear = pose === "build" || (pose === "jam" && accessory !== "hardhat")
  const hideGlasses = pose === "research"

  const body = (eye: EyeVariant, limbs: LimbProps & { dy?: number } = {}) => {
    const { dy = 0, ...rest } = limbs
    return (
      <>
        <CoreBody
          maskId={maskIds[eye]}
          transform={dy !== 0 ? `translate(0 ${dy})` : undefined}
          {...rest}
        />
        {pose === "jam" && accessory !== "hardhat" && (
          <OruAccessoryLayer accessory="headphones" dy={dy} />
        )}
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
    case "sit":
    case "stretch":
      frames = [
        <g key="i0">{body("center")}</g>,
        <g key="i1">{body("center")}</g>,
        <g key="i2">{body("blink")}</g>,
        <g key="i3">
          {body("center", {
            leftArm: <rect x="3" y="5" width="1" height="2" />,
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
        </g>,
      ]
      break

    case "watch":
    case "look":
      frames = [
        <g key="lk0">{body("left")}</g>,
        <g key="lk1">{body("center")}</g>,
        <g key="lk2">{body("right")}</g>,
        <g key="lk3">{body("center")}</g>,
      ]
      break

    case "walk":
      frames = [
        <g key="wk0">
          {body("center", {
            leftArm: <rect x="3" y="7" width="1" height="2" />,
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
        </g>,
        <g key="wk1">{body("center", { dy: -1 })}</g>,
        <g key="wk2">
          {body("center", {
            leftArm: <rect x="3" y="5" width="1" height="2" />,
            rightArm: <rect x="14" y="7" width="1" height="2" />,
          })}
        </g>,
        <g key="wk3">{body("center", { dy: -1 })}</g>,
      ]
      break

    case "think":
      frames = [
        <g key="t0">
          {body("up", { rightArm: <rect x="14" y="5" width="1" height="3" /> })}
          <rect x="14" y="2" width="1" height="1" opacity="0.55" />
        </g>,
        <g key="t1">
          {body("up", { rightArm: <rect x="14" y="5" width="1" height="3" /> })}
          <rect x="14" y="2" width="1" height="1" opacity="0.65" />
          <rect x="16" y="1" width="1" height="1" opacity="0.9" />
        </g>,
        <g key="t2">
          {body("center", { rightArm: <rect x="14" y="5" width="1" height="3" /> })}
          <rect x="16" y="1" width="1" height="1" opacity="0.8" />
          <rect x="17" y="2" width="1" height="1" opacity="1" />
        </g>,
        <g key="t3">
          {body("up", { rightArm: <rect x="14" y="5" width="1" height="3" /> })}
          <rect x="15" y="1" width="1" height="1" opacity="0.6" />
        </g>,
      ]
      break

    case "work":
      frames = [
        <g key="w0">
          {body("down", {
            leftArm: <rect x="3" y="7" width="1" height="2" />,
            rightArm: (
              <>
                <rect x="14" y="5" width="1" height="2" />
                <rect x="15" y="5" width="1" height="1" />
              </>
            ),
          })}
        </g>,
        <g key="w1">
          {body("center", {
            leftArm: (
              <>
                <rect x="3" y="5" width="1" height="2" />
                <rect x="2" y="5" width="1" height="1" />
              </>
            ),
            rightArm: <rect x="14" y="7" width="1" height="2" />,
          })}
        </g>,
        <g key="w2">
          {body("down", {
            leftArm: <rect x="3" y="5" width="1" height="2" />,
            rightArm: <rect x="14" y="5" width="1" height="2" />,
          })}
        </g>,
        <g key="w3">{body("center")}</g>,
      ]
      break

    case "build":
      frames = [
        <g key="b0">
          {body("down", { rightArm: <rect x="14" y="4" width="1" height="3" /> })}
          <OruHardHat />
          <Hammer stage="up" />
        </g>,
        <g key="b1">
          {body("down", { rightArm: <rect x="14" y="5" width="1" height="3" /> })}
          <OruHardHat />
          <Hammer stage="mid" />
        </g>,
        <g key="b2">
          {body("down", { dy: 1, rightArm: <rect x="14" y="6" width="1" height="2" /> })}
          <OruHardHat dy={1} />
          <Hammer stage="down" />
        </g>,
        <g key="b3">
          {body("center", { rightArm: <rect x="14" y="5" width="1" height="2" /> })}
          <OruHardHat />
          <Hammer stage="up" />
        </g>,
      ]
      break

    case "search":
    case "research":
      frames = [
        <g key="s0">
          {body("left", { rightArm: <rect x="14" y="5" width="1" height="2" /> })}
          <Magnifier dx={0} dy={0} />
        </g>,
        <g key="s1">
          {body("down", { rightArm: <rect x="14" y="5" width="1" height="2" /> })}
          <Magnifier dx={0} dy={1} />
        </g>,
        <g key="s2">
          {body("right", { rightArm: <rect x="14" y="5" width="1" height="2" /> })}
          <Magnifier dx={1} dy={0} />
        </g>,
        <g key="s3">
          {body("center", { rightArm: <rect x="14" y="5" width="1" height="2" /> })}
          <Magnifier dx={0} dy={1} />
        </g>,
      ]
      break

    case "paint":
      frames = [
        <g key="p0">
          {body("right", { rightArm: <rect x="14" y="5" width="1" height="2" /> })}
          <Paintbrush dy={1} tipColor="#f59e0b" />
        </g>,
        <g key="p1">
          {body("right", { rightArm: <rect x="14" y="4" width="1" height="2" /> })}
          <Paintbrush dy={-1} tipColor="#38bdf8" />
        </g>,
        <g key="p2">
          {body("up", { rightArm: <rect x="14" y="4" width="1" height="2" /> })}
          <Paintbrush dy={0} tipColor="#f43f5e" />
        </g>,
        <g key="p3">
          {body("right", { rightArm: <rect x="14" y="5" width="1" height="2" /> })}
          <Paintbrush dy={0} tipColor="#10b981" />
        </g>,
      ]
      break

    case "wave":
      frames = [
        <g key="v0">
          {body("center", {
            rightArm: (
              <>
                <rect x="14" y="5" width="1" height="2" />
                <rect x="15" y="4" width="1" height="2" />
              </>
            ),
          })}
        </g>,
        <g key="v1">
          {body("up", {
            rightArm: (
              <>
                <rect x="14" y="4" width="1" height="2" />
                <rect x="16" y="2" width="1" height="2" />
              </>
            ),
          })}
        </g>,
        <g key="v2">
          {body("blink", {
            rightArm: (
              <>
                <rect x="14" y="5" width="1" height="2" />
                <rect x="15" y="3" width="1" height="2" />
              </>
            ),
          })}
        </g>,
        <g key="v3">
          {body("up", {
            rightArm: (
              <>
                <rect x="14" y="4" width="1" height="2" />
                <rect x="16" y="2" width="1" height="2" />
              </>
            ),
          })}
        </g>,
      ]
      break

    case "jump":
    case "dance":
    case "jam":
      frames = [
        <g key="d0">
          {body("center", {
            dy: 1,
            leftArm: <rect x="2" y="6" width="2" height="1" />,
            rightArm: <rect x="14" y="6" width="2" height="1" />,
          })}
        </g>,
        <g key="d1">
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
          <MusicNote x={15} y={0} color="#38bdf8" />
        </g>,
        <g key="d2">
          {body("blink", { dy: 1 })}
          <MusicNote x={0} y={1} color="#f59e0b" />
        </g>,
        <g key="d3">
          {body("up", {
            leftArm: <rect x="2" y="5" width="2" height="1" />,
            rightArm: <rect x="14" y="5" width="2" height="1" />,
          })}
          <MusicNote x={15} y={-1} color="#10b981" />
        </g>,
      ]
      break

    case "sleep":
      frames = [
        <g key="z0" opacity="0.85">{body("blink", { dy: 1 })}</g>,
        <g key="z1" opacity="0.88">{body("blink", { dy: 1 })}</g>,
      ]
      break

    case "error":
      frames = [
        <g key="e0">
          {body("error")}
          <rect x="15" y="1" width="1" height="2" fill="#f43f5e" />
          <rect x="15" y="4" width="1" height="1" fill="#f43f5e" />
        </g>,
        <g key="e1">
          {body("left", { rightArm: <rect x="14" y="4" width="1" height="3" /> })}
          <rect x="16" y="0" width="1" height="2" fill="#f43f5e" />
          <rect x="16" y="3" width="1" height="1" fill="#f43f5e" />
        </g>,
      ]
      break
  }

  const duration = POSE_DURATION[pose] ?? 1.2
  const count = frames.length

  return (
    <span
      className={`oru-sprite ${className ?? ""}`}
      style={{ color: ORU_TINT_SWATCHES[tint] ?? "#38bdf8" }}
      data-pose={pose}
      data-animate={animate ? "true" : "false"}
      aria-hidden="true"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 18 11"
        shapeRendering="crispEdges"
        style={{
          width: "100%",
          height: "100%",
          overflow: "visible",
          transform: facing === "left" ? "scaleX(-1)" : undefined,
        }}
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
            <Frame key={index} index={index} count={count} duration={duration}>
              {frame}
            </Frame>
          ))}
        </g>
      </svg>
    </span>
  )
})
