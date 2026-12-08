"use client"

import RubberSegment from "@/components/ui/rubber-segment"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { useDeviceValue } from "@/lib/user-preference-store/device-values"
import { Group } from "../account/shared"
import { ToggleRow } from "./interaction-preferences"

const TEXT_SIZES = [
  { value: "default", label: "Default" },
  { value: "large", label: "Large" },
  { value: "larger", label: "Larger" },
]

/** Text size and motion for this device. Applied by MotionProvider. */
export function AccessibilityPreferences({ index = 4 }: { index?: number }) {
  const [size, setSize] = useDeviceValue("text-size", "default")
  const [motion, setMotion] = useDeviceValue("reduce-motion", "off")
  const [themeMotion, setThemeMotion] = useDevicePreference("theme-motion")
  const [stageGrid, setStageGrid] = useDevicePreference("stage-grid")

  return (
    <Group
      label="Accessibility"
      index={index}
      footer="Reduce motion also follows your device's own setting."
    >
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-2.5">
        <span className="min-w-0">
          <span className="block text-[13.5px] font-medium">Text size</span>
          <span className="text-muted-foreground mt-0.5 block text-[13px] leading-[1.45]">
            Scales text and controls across Orlon.
          </span>
        </span>
        <RubberSegment
          aria-label="Text size"
          size="sm"
          trackColor="var(--muted)"
          items={TEXT_SIZES}
          value={TEXT_SIZES.some((s) => s.value === size) ? size : "default"}
          onChange={(value) => setSize(value === "default" ? "" : value)}
        />
      </div>
      <ToggleRow
        title="Reduce motion"
        description="Turn off animations and moving backgrounds."
        checked={motion === "on"}
        onChange={(value) => setMotion(value ? "on" : "")}
      />
      <ToggleRow
        title="Animated backgrounds"
        description="Animate Aurora, Nebula, and Tide when reduced motion is off."
        checked={themeMotion}
        onChange={setThemeMotion}
      />
      <ToggleRow
        title="Home grid backdrop"
        description="Show a subtle architectural grid behind the start screen."
        checked={stageGrid}
        onChange={setStageGrid}
      />
    </Group>
  )
}
