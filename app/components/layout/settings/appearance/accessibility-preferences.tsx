"use client"

import RubberSegment from "@/components/ui/rubber-segment"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { settingsCopy } from "@/lib/settings-copy"
import { useChatLanguage, useDeviceValue } from "@/lib/user-preference-store/device-values"
import { Group } from "../account/shared"
import { ToggleRow } from "./interaction-preferences"

const TEXT_SIZES = ["default", "large", "larger"] as const

/** Text size and motion for this device. Applied by MotionProvider. */
export function AccessibilityPreferences({ index = 4 }: { index?: number }) {
  const { language } = useChatLanguage()
  const copy = settingsCopy[language]
  const [size, setSize] = useDeviceValue("text-size", "default")
  const [motion, setMotion] = useDeviceValue("reduce-motion", "off")
  const [themeMotion, setThemeMotion] = useDevicePreference("theme-motion")
  const [stageGrid, setStageGrid] = useDevicePreference("stage-grid")

  return (
    <Group
      label={copy.accessibility}
      index={index}
      footer={copy.motionFooter}
    >
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-2.5">
        <span className="min-w-0">
          <span className="block text-[13.5px] font-medium">{copy.textSize[0]}</span>
          <span className="text-muted-foreground mt-0.5 block text-[13px] leading-[1.45]">
            {copy.textSize[1]}
          </span>
        </span>
        <RubberSegment
          aria-label={copy.textSize[0]}
          size="sm"
          trackColor="var(--muted)"
          items={TEXT_SIZES.map((value, i) => ({ value, label: copy.sizes[i] }))}
          value={TEXT_SIZES.some((value) => value === size) ? size : "default"}
          onChange={(value) => setSize(value === "default" ? "" : value)}
        />
      </div>
      <ToggleRow
        title={copy.motion[0]}
        description={copy.motion[1]}
        checked={motion === "on"}
        onChange={(value) => setMotion(value ? "on" : "")}
      />
      <ToggleRow
        title={copy.animation[0]}
        description={copy.animation[1]}
        checked={themeMotion}
        onChange={setThemeMotion}
      />
      <ToggleRow
        title={copy.grid[0]}
        description={copy.grid[1]}
        checked={stageGrid}
        onChange={setStageGrid}
      />
    </Group>
  )
}
