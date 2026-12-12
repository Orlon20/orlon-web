"use client"

import { cn } from "@/lib/utils"
import { motion, useReducedMotion } from "motion/react"
import type { ReactNode } from "react"

/**
 * The shared empty / unavailable state: a small fanned stack of cards with
 * the destination's icon on the front one, a title, a line of copy and
 * optional actions. The stack spreads a little on hover.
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
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={cn(
        "group/empty flex flex-col items-center px-6 text-center",
        className
      )}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="relative mb-6 h-[84px] w-[112px]" aria-hidden>
        <span className="bg-muted border-border ease-standard absolute inset-x-3 top-1.5 bottom-1.5 [transform:rotate(-9deg)_translateX(-14px)] rounded-2xl border shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-transform duration-300 group-hover/empty:[transform:rotate(-13deg)_translateX(-22px)] motion-reduce:transition-none dark:shadow-none" />
        <span className="bg-muted border-border ease-standard absolute inset-x-3 top-1.5 bottom-1.5 [transform:rotate(9deg)_translateX(14px)] rounded-2xl border shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-transform duration-300 group-hover/empty:[transform:rotate(13deg)_translateX(22px)] motion-reduce:transition-none dark:shadow-none" />
        <span className="bg-card border-border ease-standard absolute inset-x-3 inset-y-0 grid place-items-center rounded-2xl border shadow-[0_6px_20px_-8px_rgb(0_0_0/0.18)] transition-transform duration-300 group-hover/empty:-translate-y-1 motion-reduce:transition-none dark:[box-shadow:var(--floating-shadow)]">
          <span className="bg-muted text-foreground/85 grid size-10 place-items-center rounded-xl [&_svg]:size-5">
            {icon}
          </span>
        </span>
      </div>
      {headingLevel === 1 ? (
        <h1 className="text-xl leading-7 font-medium tracking-tight md:text-[22px]">
          {title}
        </h1>
      ) : headingLevel === 2 ? (
        <h2 className="text-xl leading-7 font-medium tracking-tight md:text-[22px]">
          {title}
        </h2>
      ) : (
        <h3 className="text-xl leading-7 font-medium tracking-tight md:text-[22px]">
          {title}
        </h3>
      )}
      <p className="text-muted-foreground mt-1.5 max-w-sm text-sm leading-6 text-balance">
        {description}
      </p>
      {children && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {children}
        </div>
      )}
    </motion.div>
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
