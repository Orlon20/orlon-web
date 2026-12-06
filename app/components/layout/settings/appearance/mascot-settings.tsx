"use client"

import { OruSprite, type OruPose } from "@/components/icons/oru-sprite"
import RubberSegment from "@/components/ui/rubber-segment"
import {
  DEFAULT_ORU_CUSTOMIZATION,
  ORU_ACCESSORY_OPTIONS,
  ORU_MOTION_OPTIONS,
  ORU_PLACEMENT_OPTIONS,
  ORU_SIZE_OPTIONS,
  ORU_TINT_OPTIONS,
  getOruComposerDimensions,
  resolveEffectiveOruMotion,
  resolveOruTintColor,
  useOruCustomization,
  type OruAccessory,
  type OruMotion,
  type OruPlacement,
  type OruSize,
} from "@/lib/orlon/oru-preferences"
import { useDeviceValue } from "@/lib/user-preference-store/device-values"
import { cn } from "@/lib/utils"
import { RotateCcw } from "lucide-react"
import { useReducedMotion } from "motion/react"
import { useEffect, useState } from "react"
import { Group } from "../account/shared"
import { ToggleRow } from "./interaction-preferences"

const PREVIEW_POSES: ReadonlyArray<{ pose: OruPose; label: string }> = [
  { pose: "idle", label: "Idle" },
  { pose: "walk", label: "Walk" },
  { pose: "sit", label: "Sit" },
  { pose: "wave", label: "Wave" },
  { pose: "jump", label: "Jump" },
  { pose: "dance", label: "Dance" },
  { pose: "jam", label: "Jam" },
  { pose: "think", label: "Think" },
  { pose: "build", label: "Build" },
  { pose: "search", label: "Search" },
  { pose: "research", label: "Research" },
  { pose: "paint", label: "Paint" },
  { pose: "sleep", label: "Sleep" },
]

const PLACEMENT_SEGMENTS: Array<{ value: OruPlacement; label: string }> = [
  { value: "both", label: "Both" },
  { value: "composer", label: "Composer" },
  { value: "greeting", label: "Greeting" },
]

export function MascotSettings() {
  const oru = useOruCustomization()
  const [reduceSetting] = useDeviceValue("reduce-motion", "off")
  const systemReduced = useReducedMotion()
  const systemReduce = reduceSetting === "on" || systemReduced === true
  const effectiveMotion = resolveEffectiveOruMotion(oru.motion, systemReduce)
  const animatePreview =
    effectiveMotion !== "reduced" && effectiveMotion !== "minimal"

  const [previewPose, setPreviewPose] = useState<OruPose>("idle")
  const [tapPose, setTapPose] = useState<OruPose | null>(null)

  useEffect(() => {
    if (!tapPose) return
    const timer = window.setTimeout(() => setTapPose(null), 1600)
    return () => window.clearTimeout(timer)
  }, [tapPose])

  const dims = getOruComposerDimensions(oru.size)
  const stageWidth = Math.round(dims.width * 1.45)
  const stageHeight = Math.round(dims.height * 1.45)
  const tintColor = resolveOruTintColor(oru.tint)
  const activePose = tapPose ?? previewPose

  const isCustomized =
    oru.enabled !== DEFAULT_ORU_CUSTOMIZATION.enabled ||
    oru.placement !== DEFAULT_ORU_CUSTOMIZATION.placement ||
    oru.motion !== DEFAULT_ORU_CUSTOMIZATION.motion ||
    oru.size !== DEFAULT_ORU_CUSTOMIZATION.size ||
    oru.accessory !== DEFAULT_ORU_CUSTOMIZATION.accessory ||
    oru.tint !== DEFAULT_ORU_CUSTOMIZATION.tint

  const activePlacementMeta = ORU_PLACEMENT_OPTIONS.find(
    (o) => o.value === oru.placement
  )
  const activeMotionMeta = ORU_MOTION_OPTIONS.find(
    (o) => o.value === oru.motion
  )

  const handlePreviewTap = () => {
    const reactions: OruPose[] = animatePreview
      ? ["wave", "jump", "dance", "jam", "stretch"]
      : ["wave"]
    const choices = reactions.filter((p) => p !== tapPose)
    const next = choices[Math.floor(Math.random() * choices.length)] ?? "wave"
    setTapPose(next)
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Live interactive preview */}
      <div className="border-(--edge) bg-foreground/[0.03] overflow-hidden rounded-2xl border">
        <div className="relative flex min-h-[126px] flex-col items-center justify-end px-4 pt-6 pb-0">
          {!oru.enabled && (
            <span className="text-muted-foreground bg-background/85 border-(--edge) absolute top-3 right-3 rounded-full border px-2.5 py-0.5 text-[11px] font-medium">
              Hidden
            </span>
          )}
          <button
            type="button"
            onClick={handlePreviewTap}
            title="Click Oru to react"
            aria-label="Preview Oru companion (click to react)"
            style={{
              width: `${stageWidth}px`,
              height: `${stageHeight}px`,
              color: tintColor,
            }}
            className={cn(
              "mb-[-1px] cursor-pointer border-0 bg-transparent p-0 transition-[width,height,opacity] duration-200 select-none active:scale-95",
              !tintColor && "text-foreground/90",
              !oru.enabled && "opacity-35"
            )}
          >
            <OruSprite
              pose={activePose}
              accessory={oru.accessory}
              animate={animatePreview}
              className="size-full"
            />
          </button>
          <div className="border-(--edge) bg-background/75 w-full max-w-[280px] rounded-t-xl border border-b-0 px-3.5 py-2">
            <p className="text-muted-foreground/70 truncate text-[12px]">
              Ask Orlon anything...
            </p>
          </div>
        </div>

        <div className="border-(--edge) bg-background/50 border-t px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-1">
            {PREVIEW_POSES.map((item) => {
              const selected = !tapPose && previewPose === item.pose
              return (
                <button
                  key={item.pose}
                  type="button"
                  onClick={() => {
                    setTapPose(null)
                    setPreviewPose(item.pose)
                  }}
                  aria-pressed={selected}
                  className={cn(
                    "ease-standard cursor-pointer touch-manipulation rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors duration-(--duration-hover) max-sm:min-h-8 max-sm:px-3 max-sm:py-1.5 max-sm:text-xs",
                    selected
                      ? "bg-selected text-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-accent"
                  )}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Presence */}
      <Group label="Presence" index={0}>
        <ToggleRow
          title="Show Oru mascot"
          description="Show Oru on the start screen and composer edge."
          checked={oru.enabled}
          onChange={oru.setEnabled}
        />
        <div
          className={cn(
            "flex flex-col gap-2.5 px-4 py-3 transition-opacity",
            !oru.enabled && "pointer-events-none opacity-45"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13.5px] font-medium">Placement</span>
            <RubberSegment
              items={PLACEMENT_SEGMENTS}
              value={oru.placement}
              onChange={(value) => oru.setPlacement(value as OruPlacement)}
              aria-label="Mascot placement"
              size="sm"
              trackColor="var(--muted)"
            />
          </div>
          {activePlacementMeta && (
            <p className="text-muted-foreground text-[12.5px] leading-[1.45]">
              {activePlacementMeta.description}
            </p>
          )}
        </div>
      </Group>

      {/* Motion & Size */}
      <Group
        label="Behavior & size"
        index={1}
        footer={
          systemReduce
            ? "Reduce motion is currently enabled in Appearance/system settings, keeping Oru still."
            : undefined
        }
      >
        <div
          className={cn(
            "flex flex-col gap-2.5 px-4 py-3 transition-opacity",
            !oru.enabled && "pointer-events-none opacity-45"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13.5px] font-medium">Liveliness</span>
            <RubberSegment
              items={ORU_MOTION_OPTIONS.map((o) => ({
                value: o.value,
                label: o.label,
              }))}
              value={oru.motion}
              onChange={(value) => oru.setMotion(value as OruMotion)}
              aria-label="Mascot liveliness"
              size="sm"
              trackColor="var(--muted)"
            />
          </div>
          {activeMotionMeta && (
            <p className="text-muted-foreground text-[12.5px] leading-[1.45]">
              {activeMotionMeta.description}
            </p>
          )}
        </div>
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 px-4 py-3 transition-opacity",
            !oru.enabled && "pointer-events-none opacity-45"
          )}
        >
          <div>
            <span className="block text-[13.5px] font-medium">Size</span>
            <span className="text-muted-foreground mt-0.5 block text-[12.5px]">
              Adjusts Oru on both greeting and composer.
            </span>
          </div>
          <RubberSegment
            items={[...ORU_SIZE_OPTIONS]}
            value={oru.size}
            onChange={(value) => oru.setSize(value as OruSize)}
            aria-label="Mascot size"
            size="sm"
            trackColor="var(--muted)"
          />
        </div>
      </Group>

      {/* Style */}
      <Group label="Style" index={2}>
        <div
          className={cn(
            "flex flex-col gap-2.5 px-4 py-3 transition-opacity",
            !oru.enabled && "pointer-events-none opacity-45"
          )}
        >
          <span className="text-[13.5px] font-medium">Accessory</span>
          <div className="flex flex-wrap gap-1.5">
            {ORU_ACCESSORY_OPTIONS.map((option) => {
              const selected = oru.accessory === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => oru.setAccessory(option.value as OruAccessory)}
                  aria-pressed={selected}
                  className={cn(
                    "ease-standard focus-visible:ring-ring flex cursor-pointer touch-manipulation items-center gap-2 rounded-xl border px-3 py-1.5 text-[13px] font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] max-sm:min-h-10 max-sm:min-w-[calc(50%-0.25rem)] max-sm:flex-1",
                    selected
                      ? "border-foreground/25 bg-selected text-foreground"
                      : "border-(--edge) bg-background/40 text-muted-foreground hover:text-foreground hover:bg-accent"
                  )}
                >
                  <span
                    className="inline-block h-[15px] w-[24px] shrink-0"
                    style={tintColor ? { color: tintColor } : undefined}
                  >
                    <OruSprite
                      pose="idle"
                      accessory={option.value}
                      animate={false}
                      className="size-full"
                    />
                  </span>
                  <span>{option.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-opacity",
            !oru.enabled && "pointer-events-none opacity-45"
          )}
        >
          <div>
            <span className="block text-[13.5px] font-medium">Color</span>
            <span className="text-muted-foreground mt-0.5 block text-[12.5px]">
              {ORU_TINT_OPTIONS.find((t) => t.value === oru.tint)?.label}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Mascot color">
            {ORU_TINT_OPTIONS.map((option) => {
              const selected = oru.tint === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={option.label}
                  title={option.label}
                  onClick={() => oru.setTint(option.value)}
                  className={cn(
                    "focus-visible:ring-ring relative grid size-7 cursor-pointer touch-manipulation place-items-center rounded-full border transition-transform outline-none focus-visible:ring-[3px] active:scale-95 max-sm:size-9",
                    selected
                      ? "border-foreground ring-foreground/20 ring-2"
                      : "border-(--edge) hover:scale-105"
                  )}
                >
                  <span
                    className={cn(
                      "size-4.5 rounded-full max-sm:size-5",
                      !option.swatch &&
                        "bg-gradient-to-br from-foreground to-foreground/40"
                    )}
                    style={
                      option.swatch
                        ? { backgroundColor: option.swatch }
                        : undefined
                    }
                  />
                </button>
              )
            })}
          </div>
        </div>
      </Group>

      {isCustomized && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={oru.resetAll}
            className="text-muted-foreground hover:text-foreground hover:bg-accent ease-standard flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-medium transition-colors duration-(--duration-hover)"
          >
            <RotateCcw className="size-3.5" strokeWidth={1.8} />
            Reset to defaults
          </button>
        </div>
      )}
    </div>
  )
}
