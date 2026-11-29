"use client"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import type { LucideIcon } from "lucide-react"

/**
 * The fixed layer every page uses for its header actions. Keeping this in one
 * place means Your images, Your models and future actions always line up with
 * the app header's controls on both sides of the phone breakpoint.
 */
export const HEADER_ACTIONS_POSITION =
  "fixed top-[calc(env(safe-area-inset-top)+0.5rem)] right-16 z-(--z-nav) flex items-center gap-1 md:top-[calc(env(safe-area-inset-top)+0.625rem)] md:right-2"

/**
 * A page action in the app header (Your images, Your models, New). On phones
 * it is the same 40px circle as the header's new-chat button beside it (card
 * surface, hairline border, soft shadow); on desktop it shows its label as a
 * compact pill.
 */
export function HeaderAction({
  icon: Icon,
  label,
  onClick,
  compact = false,
  className,
}: {
  icon: LucideIcon
  label: string
  onClick: () => void
  /** Icon only at every size (tight headers); the label becomes a tooltip. */
  compact?: boolean
  className?: string
}) {
  const button = (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        // One background per state. Two background utilities on one element
        // left it ambiguous which painted, and a header control that paints
        // twice shows as a doubled edge while the page scrolls under it.
        "text-foreground/90 hover:text-foreground hover:bg-muted active:bg-muted/70 bg-card md:bg-transparent max-md:border-input focus-visible:ring-ring inline-flex size-10 shrink-0 items-center justify-center gap-1.5 rounded-full p-0 transition-[color,background-color,transform] duration-(--duration-hover) outline-none focus-visible:ring-[3px] active:scale-[0.96] max-md:border max-md:shadow-xs",
        compact
          ? "md:size-9"
          : "md:text-muted-foreground md:h-9 md:w-auto md:px-3 md:text-sm md:font-medium",
        className
      )}
    >
      <Icon
        className={compact ? "size-5 md:size-[18px]" : "size-5 md:size-4"}
        strokeWidth={1.8}
      />
      <span className={compact ? "sr-only" : "max-md:sr-only"}>{label}</span>
    </button>
  )
  if (!compact) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
