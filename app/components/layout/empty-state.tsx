"use client"

import { cn } from "@/lib/utils"
import type { ReactNode } from "react"

/**
 * The shared empty / unavailable state: a small fanned stack of cards with
 * the destination's icon on the front one, a title, a line of copy and
 * optional actions.
 */
export function EmptyState({
  icon,
  title,
  description,
  children,
  className,
  headingLevel = 1,
}: {
  icon: ReactNode
  title: string
  description: ReactNode
  children?: ReactNode
  className?: string
  /** Heading level for the title. Pages use 1 (theirs is the only heading);
   * inside a dialog under its own title, pass 2+. */
  headingLevel?: 1 | 2 | 3
}) {
  const Heading = `h${headingLevel}` as const
  return (
    <div className={cn("flex flex-col items-center px-4 text-center", className)}>
      <div className="relative mb-6 h-[84px] w-[112px]" aria-hidden>
        <span className="bg-muted border-border absolute inset-x-3 inset-y-2 -translate-x-3 -rotate-9 rounded-2xl border" />
        <span className="bg-muted border-border absolute inset-x-3 inset-y-2 translate-x-3 rotate-9 rounded-2xl border" />
        <span className="bg-card border-border absolute inset-x-3 inset-y-0 grid place-items-center rounded-2xl border shadow-sm dark:shadow-none">
          <span className="bg-muted text-foreground/85 grid size-10 place-items-center rounded-xl [&_svg]:size-5">
            {icon}
          </span>
        </span>
      </div>
      <Heading className="text-xl leading-7 font-medium tracking-tight md:text-[22px]">{title}</Heading>
      <p className="text-muted-foreground mt-2 max-w-sm text-sm leading-6 text-balance wrap-anywhere">
        {description}
      </p>
      {children && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {children}
        </div>
      )}
    </div>
  )
}

/** Pill buttons that sit under an empty state. */
export const EMPTY_ACTION =
  "focus-visible:ring-ring ease-standard inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-[background-color,scale] duration-(--duration-hover) outline-none focus-visible:ring-[3px] active:scale-[0.97] pointer-coarse:min-h-11"
export const EMPTY_PRIMARY = cn(
  EMPTY_ACTION,
  "bg-primary text-primary-foreground hover:bg-primary/90"
)
export const EMPTY_SECONDARY = cn(
  EMPTY_ACTION,
  "border-input hover:bg-accent border font-normal"
)
export const EMPTY_PAGE =
  "flex min-h-full w-full flex-col items-center justify-center px-4 py-20 md:px-6"
