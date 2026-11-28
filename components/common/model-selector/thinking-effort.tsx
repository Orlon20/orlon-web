"use client"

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
import { motion, useReducedMotion } from "motion/react"

type ThinkingEffortControlProps = {
  model?: ModelConfig
  className?: string
}

export function ThinkingEffortControl({
  model,
  className,
}: ThinkingEffortControlProps) {
  const effort = useThinkingEffort()
  const reduceMotion = useReducedMotion()
  const enabled = supportsThinkingEffort(model)

  let description: string
  if (!model) {
    description = ""
  } else if (enabled) {
    description = model.automatic
      ? `${THINKING_EFFORT_DESCRIPTIONS[effort]} Orlon adapts within this level.`
      : THINKING_EFFORT_DESCRIPTIONS[effort]
  } else if (model.reasoning) {
    description = "This model's reasoning depth is fixed."
  } else {
    description = "This model doesn't use thinking."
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
      <div
        role="radiogroup"
        aria-labelledby="thinking-effort-label"
        className={cn(
          "bg-muted/70 relative grid grid-cols-3 rounded-xl p-0.5",
          !enabled && "opacity-50"
        )}
      >
        {THINKING_EFFORTS.map((level) => {
          const selected = effort === level
          return (
            <button
              key={level}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={!enabled}
              onClick={() => setThinkingEffort(level)}
              className={cn(
                "relative h-9 rounded-lg text-xs font-medium transition-colors duration-(--duration-select) md:h-8",
                "focus-visible:ring-ring focus-visible:ring-[3px] focus-visible:outline-none",
                selected
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
                !enabled && "cursor-not-allowed"
              )}
            >
              {selected && enabled && (
                <motion.span
                  layoutId="thinking-effort-indicator"
                  className="bg-background dark:bg-selected absolute inset-0 rounded-lg shadow-[0_1px_2px_rgb(0_0_0/0.08)] dark:shadow-none"
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 500, damping: 38 }
                  }
                />
              )}
              <span className="relative">{THINKING_EFFORT_LABELS[level]}</span>
            </button>
          )
        })}
      </div>
      <p className="text-muted-foreground min-h-8 text-xs leading-4">
        {description}
      </p>
    </div>
  )
}
