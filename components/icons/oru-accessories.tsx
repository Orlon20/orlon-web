import type { OruAccessory } from "@/lib/orlon/oru-preferences-config"

/** Pixel-art construction hard hat used in build poses and 3D Creator. */
export function OruHardHat({ dy = 0 }: { dy?: number }) {
  return (
    <g transform={dy !== 0 ? `translate(0 ${dy})` : undefined}>
      <rect x="5" y="0" width="8" height="2" fill="#f59e0b" />
      <rect x="6" y="0" width="6" height="1" fill="#fde68a" />
      <rect x="3" y="2" width="12" height="1" fill="#fbbf24" />
      <rect x="8" y="1" width="1" height="1" fill="#d97706" />
    </g>
  )
}

/**
 * Shared pixel-art accessories positioned on Oru's 18px-wide coordinate grid.
 * Works across both OruSprite (composer) and OrlonMascot (greeting).
 */
export function OruAccessoryLayer({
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
          {/* Red cap leaning right, a white brim and a pompom at the tip. */}
          <rect x="10" y="0" width="3" height="1" fill="#b91c1c" />
          <rect x="7" y="1" width="6" height="1" fill="#dc2626" />
          <rect x="5" y="2" width="9" height="1" fill="#dc2626" />
          <rect x="6" y="2" width="2" height="1" fill="#ef4444" />
          <rect x="13" y="0" width="1" height="1" fill="#b91c1c" />
          <rect x="14" y="0" width="2" height="2" fill="#f8fafc" />
          <rect x="4" y="3" width="11" height="1" fill="#e2e8f0" />
          <rect x="5" y="3" width="4" height="1" fill="#ffffff" />
        </g>
      )

    default:
      return null
  }
}
