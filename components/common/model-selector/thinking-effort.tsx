"use client"

import RubberSegment from "@/components/ui/rubber-segment"
import type { ModelConfig } from "@/lib/models/types"
import {
  supportsThinkingEffort,
  THINKING_EFFORT_DESCRIPTIONS,
  THINKING_EFFORT_LABELS,
  THINKING_EFFORTS,
} from "@/lib/thinking-effort/config"
import {
  setThinkingEffort,
  useThinkingEffort,
} from "@/lib/thinking-effort/store"
import { cn } from "@/lib/utils"

type ThinkingEffortControlProps = {
  model?: ModelConfig
  className?: string
}

export function ThinkingEffortControl({
  model,
  className,
}: ThinkingEffortControlProps) {
  const effort = useThinkingEffort()
  const enabled = supportsThinkingEffort(model)
  const items = THINKING_EFFORTS.map((level) => ({
    value: level,
    label: THINKING_EFFORT_LABELS[level],
  }))

  let description: string
  if (!model) {
    description = ""
  } else if (enabled) {
    description = THINKING_EFFORT_DESCRIPTIONS[effort]
  } else if (model.reasoning) {
    description = "Fixed reasoning depth."
  } else {
    description = "No thinking for this model."
  }

  return (
    <div
      className={cn(
        "flex shrink-0 flex-col gap-1.5 border-b px-3 py-2.5",
        className
      )}
    >
      <span
        id="thinking-effort-label"
        className="text-muted-foreground text-xs font-medium"
      >
        Thinking effort
      </span>
      <RubberSegment
        items={items}
        value={effort}
        onChange={(value) => setThinkingEffort(value as typeof effort)}
        disabled={!enabled}
        aria-label="Thinking effort"
        className="w-full"
        trackColor="var(--card)"
        thumbColor="var(--selected)"
        textColor="var(--muted-foreground)"
        activeTextColor="var(--foreground)"
        size="md"
        radius={10}
        inset={3}
        equalSlots
        stretch={100}
        squash={3}
        speed={1}
        glide={75}
        draggable
      />
      <p className="text-muted-foreground min-h-8 text-xs leading-4">
        {description}
      </p>
    </div>
  )
}
