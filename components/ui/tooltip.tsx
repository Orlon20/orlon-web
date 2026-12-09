"use client"

import { cn } from "@/lib/utils"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import * as React from "react"

function TooltipProvider({
  delayDuration = 0,
  skipDelayDuration = 300,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      delayDuration={delayDuration}
      skipDelayDuration={skipDelayDuration}
      {...props}
    />
  )
}

function Tooltip({
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />
}

function TooltipTrigger({
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

function TooltipContent({
  className,
  sideOffset = 0,
  tone = "default",
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content> & {
  /** `warm` reads as a hint rather than a label: used for advice and tips. */
  tone?: "default" | "warm"
}) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        data-tone={tone}
        sideOffset={sideOffset}
        className={cn(
          "animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1 z-(--z-tooltip) w-fit rounded-xl px-2.5 py-1.5 text-xs font-medium text-balance shadow-[0_6px_20px_-8px_rgb(0_0_0/0.35)] ring-1 ring-black/5 dark:shadow-[0_8px_24px_-10px_rgb(0_0_0/0.8)] dark:ring-white/10",
          tone === "warm"
            ? "bg-warning text-warning-foreground dark:bg-warning dark:text-warning-foreground"
            : "bg-primary text-primary-foreground dark:bg-accent dark:text-accent-foreground",
          className
        )}
        {...props}
      >
        {children}
        <TooltipPrimitive.Arrow
          data-slot="tooltip-arrow"
          className={cn(
            "size-2.5 translate-y-[calc(-50%_-_2px)] rotate-45 rounded-[2px]",
            tone === "warm"
              ? "bg-warning fill-warning"
              : "bg-primary fill-primary dark:bg-accent dark:fill-accent"
          )}
        />
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
