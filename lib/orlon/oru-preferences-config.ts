export type OruPlacement = "both" | "composer" | "greeting"
export type OruMotion = "playful" | "calm" | "minimal"
export type OruSize = "compact" | "default" | "large"
export type OruAccessory = "none" | "cap" | "headphones" | "glasses" | "crown" | "hardhat" | "santa"
export type OruTint = "auto" | "sky" | "emerald" | "amber" | "violet" | "rose"

export interface OruCustomization {
  enabled: boolean
  placement: OruPlacement
  motion: OruMotion
  size: OruSize
  accessory: OruAccessory
  tint: OruTint
}

export const DEFAULT_ORU_CUSTOMIZATION: OruCustomization = {
  enabled: true,
  placement: "both",
  motion: "playful",
  size: "default",
  accessory: "none",
  tint: "auto",
}

export const ORU_PLACEMENT_OPTIONS: ReadonlyArray<{
  value: OruPlacement
  label: string
  description: string
}> = [
  {
    value: "both",
    label: "Greeting + Composer",
    description: "Starts above the greeting and moves onto the composer in chat.",
  },
  {
    value: "composer",
    label: "Composer only",
    description: "Stays perched on the message box while you work.",
  },
  {
    value: "greeting",
    label: "Greeting only",
    description: "Appears only on the empty start screen.",
  },
]

export const ORU_MOTION_OPTIONS: ReadonlyArray<{
  value: OruMotion
  label: string
  description: string
}> = [
  {
    value: "playful",
    label: "Playful",
    description: "Wanders the composer rim, reacts to taps, and switches poses freely.",
  },
  {
    value: "calm",
    label: "Calm",
    description: "Stays parked in place with blinks, breathing, and status expressions.",
  },
  {
    value: "minimal",
    label: "Still",
    description: "Keeps crisp status poses without walking, hopping, or ambient motion.",
  },
]

export const ORU_SIZE_OPTIONS: ReadonlyArray<{
  value: OruSize
  label: string
}> = [
  { value: "compact", label: "Compact" },
  { value: "default", label: "Standard" },
  { value: "large", label: "Large" },
]

export const ORU_ACCESSORY_OPTIONS: ReadonlyArray<{
  value: OruAccessory
  label: string
}> = [
  { value: "none", label: "Classic" },
  { value: "cap", label: "Cap" },
  { value: "headphones", label: "Headphones" },
  { value: "glasses", label: "Glasses" },
  { value: "crown", label: "Crown" },
  { value: "hardhat", label: "Hard hat" },
  { value: "santa", label: "Santa hat" },
]

export const ORU_TINT_OPTIONS: ReadonlyArray<{
  value: OruTint
  label: string
  swatch?: string
}> = [
  { value: "auto", label: "Match theme" },
  { value: "sky", label: "Sky", swatch: "#0ea5e9" },
  { value: "emerald", label: "Mint", swatch: "#10b981" },
  { value: "amber", label: "Amber", swatch: "#f59e0b" },
  { value: "violet", label: "Violet", swatch: "#8b5cf6" },
  { value: "rose", label: "Coral", swatch: "#f43f5e" },
]

function sanitizeOption<T extends string>(
  value: string | null | undefined,
  allowed: readonly T[],
  fallback: T
): T {
  if (value && (allowed as readonly string[]).includes(value)) {
    return value as T
  }
  return fallback
}

const PLACEMENTS = ["both", "composer", "greeting"] as const
const MOTIONS = ["playful", "calm", "minimal"] as const
const SIZES = ["compact", "default", "large"] as const
const ACCESSORIES = ["none", "cap", "headphones", "glasses", "crown", "hardhat", "santa"] as const
const TINTS = ["auto", "sky", "emerald", "amber", "violet", "rose"] as const

export function sanitizeOruPlacement(value?: string | null): OruPlacement {
  return sanitizeOption(value, PLACEMENTS, DEFAULT_ORU_CUSTOMIZATION.placement)
}

export function sanitizeOruMotion(value?: string | null): OruMotion {
  return sanitizeOption(value, MOTIONS, DEFAULT_ORU_CUSTOMIZATION.motion)
}

export function sanitizeOruSize(value?: string | null): OruSize {
  return sanitizeOption(value, SIZES, DEFAULT_ORU_CUSTOMIZATION.size)
}

export function sanitizeOruAccessory(value?: string | null): OruAccessory {
  return sanitizeOption(value, ACCESSORIES, DEFAULT_ORU_CUSTOMIZATION.accessory)
}

export function sanitizeOruTint(value?: string | null): OruTint {
  return sanitizeOption(value, TINTS, DEFAULT_ORU_CUSTOMIZATION.tint)
}

export function resolveOruTintColor(tint: OruTint): string | undefined {
  return ORU_TINT_OPTIONS.find((item) => item.value === tint)?.swatch
}

export function shouldShowOruOnSurface(
  enabled: boolean,
  placement: OruPlacement,
  surface: "greeting" | "composer"
): boolean {
  if (!enabled) return false
  return placement === "both" || placement === surface
}

export function getOruComposerDimensions(size: OruSize): {
  width: number
  height: number
} {
  switch (size) {
    case "compact":
      return { width: 42, height: 25 }
    case "large":
      return { width: 60, height: 36 }
    default:
      return { width: 50, height: 30 }
  }
}

export function getOruGreetingSizeClasses(size: OruSize): string {
  switch (size) {
    case "compact":
      return "mb-2.5 h-7 w-[36px] max-md:mb-1.5 sm:h-8 sm:w-[40px]"
    case "large":
      return "mb-3.5 h-11 w-[56px] max-md:mb-2.5 sm:h-12 sm:w-[60px]"
    default:
      return "mb-3 h-9 w-[46px] max-md:mb-2 sm:h-10 sm:w-[50px]"
  }
}

export function resolveEffectiveOruMotion(
  motion: OruMotion,
  reduceMotionSetting?: string | boolean | null
): OruMotion | "reduced" {
  if (reduceMotionSetting === true || reduceMotionSetting === "on") {
    return "reduced"
  }
  return motion
}

/**
 * What Oru actually wears. The Christmas theme puts a Santa hat on the
 * default, bare-headed Oru; any accessory the person picked still wins.
 */
export function wornOruAccessory(accessory: OruAccessory, theme?: string | null): OruAccessory {
  return accessory === "none" && theme === "christmas" ? "santa" : accessory
}
