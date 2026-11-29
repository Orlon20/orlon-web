"use client"

import RubberSegment from "@/components/ui/rubber-segment"
import type { ModelConfig } from "@/lib/models/types"
import {
  parseThinkingEffort,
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

const items = THINKING_EFFORTS.map((value) => ({
  value,
  label: THINKING_EFFORT_LABELS[value],
}))

export function ThinkingEffortControl({
  model,
  className,
  showDefault = false,
}: {
  model?: ModelConfig
  className?: string
  showDefault?: boolean
}) {
  const effort = useThinkingEffort()
  const enabled = showDefault || supportsThinkingEffort(model)

  return (
    <div className={cn("border-border/60 flex shrink-0 flex-col gap-1.5 border-b px-3 py-2", className)}>
      <div className="flex min-w-0 items-baseline justify-between gap-2 text-xs">
        <span className="text-muted-foreground shrink-0 font-medium">
          Thinking effort
        </span>
        {enabled && (
          <span aria-live="polite" className="text-muted-foreground truncate text-[11px]">
            {THINKING_EFFORT_DESCRIPTIONS[effort]}
          </span>
        )}
      </div>
      {enabled ? (
        <RubberSegment
          items={items}
          value={effort}
          onChange={(value) => {
            const next = parseThinkingEffort(value)
            if (next) setThinkingEffort(next)
          }}
          aria-label="Thinking effort"
          className="w-full min-w-0"
          trackColor="var(--muted)"
          size={showDefault ? "md" : "sm"}
          radius={9}
          inset={2}
        />
      ) : (
        <p className="text-muted-foreground text-xs leading-4">
          {model?.reasoning ? "Fixed reasoning depth." : "Unavailable for this model."}
        </p>
      )}
    </div>
  )
}
