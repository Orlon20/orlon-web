"use client"

import { OrlonWordmark } from "@/components/icons/orlon"
import { EASE_STANDARD } from "@/lib/motion"
import { cn } from "@/lib/utils"
import {
  ArrowUp,
  ChevronDown,
  LayoutGrid,
  Plus,
  RotateCw,
  Search,
  SquarePen,
} from "lucide-react"
import { motion, useInView, useReducedMotion } from "motion/react"
import { useRef } from "react"

/**
 * The Orlon Code desktop window, drawn in HTML so it stays sharp at any width.
 *
 * The session lattice behind the type is an SVG pattern rather than art, so the
 * whole frame — pattern, wordmark, composer — scales with its column.
 */
const ICON = "size-[max(10px,1.5cqw)] shrink-0"

export function CodeWindow({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.35 })
  const reduce = useReducedMotion()
  const playing = inView || reduce
  const rise = (delay: number) => ({
    initial: reduce ? false : { opacity: 0, y: 10 },
    animate: playing ? { opacity: 1, y: 0 } : undefined,
    transition: { duration: 0.55, delay, ease: EASE_STANDARD },
  })

  return (
    <div
      ref={ref}
      className={cn(
        "@container relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-white/[0.09] bg-[#0b0b0d] text-white",
        className
      )}
    >
      <SessionGrid />

      <div className="relative flex h-full flex-col">
        <header className="flex shrink-0 items-center gap-[1.6cqw] px-[2.4cqw] py-[1.5cqw]">
          <LayoutGrid aria-hidden className={cn(ICON, "text-white/55")} strokeWidth={1.8} />
          <Search aria-hidden className={cn(ICON, "text-white/55")} strokeWidth={1.8} />
          <span className="ml-[1cqw] inline-flex items-center gap-[0.8cqw] rounded-[0.6cqw] bg-white/[0.07] px-[1.6cqw] py-[0.7cqw] text-[clamp(9px,1.4cqw,12px)] text-white/75">
            <SquarePen aria-hidden className="size-[max(9px,1.4cqw)]" strokeWidth={1.8} />
            Session
          </span>
          <Plus aria-hidden className={cn(ICON, "text-white/55")} strokeWidth={1.8} />
          <span className="ml-auto grid size-[max(18px,2.4cqw)] place-items-center rounded-full border border-white/25 text-[clamp(8px,1.1cqw,10px)] font-medium text-white/80">
            O
          </span>
        </header>

        <div className="flex min-h-0 flex-1 flex-col justify-center px-[9cqw] pb-[3cqw]">
          <motion.div {...rise(0)} className="flex flex-col items-center text-center">
            <OrlonWordmark className="h-[max(14px,2.4cqw)] w-auto text-white/45" />
            <p className="mt-[1.2cqw] text-[clamp(17px,2.6cqw,26px)] leading-none font-medium tracking-[-0.03em] text-white">
              New session
            </p>
          </motion.div>

          <motion.div {...rise(0.16)} className="mt-[2.4cqw] rounded-[0.9cqw] border border-white/[0.07] bg-white/[0.035] px-[1.8cqw] pt-[1.4cqw] pb-[1cqw]">
            <p className="text-[clamp(10px,1.5cqw,12.5px)] leading-[1.6] text-white/60">
              Ask anything, / for commands, @ for context...
            </p>
            <div className="mt-[1.4cqw] flex items-center gap-[1.4cqw] text-[clamp(9px,1.35cqw,11.5px)] text-white/65">
              <span className="inline-flex items-center gap-[0.6cqw]">
                <Plus aria-hidden className="size-[max(10px,1.3cqw)]" strokeWidth={1.8} />
                Build
                <ChevronDown aria-hidden className="size-[max(9px,1.1cqw)] text-white/60" strokeWidth={2} />
              </span>
              <span className="inline-flex items-center gap-[0.6cqw]">
                Orlon Auto
                <ChevronDown aria-hidden className="size-[max(9px,1.1cqw)] text-white/60" strokeWidth={2} />
              </span>
              <span className="ml-auto inline-flex items-center gap-[0.6cqw] text-white/60">
                <RotateCw aria-hidden className="size-[max(9px,1.1cqw)]" strokeWidth={1.8} />
                7% today
                <ChevronDown aria-hidden className="size-[max(9px,1cqw)] -rotate-90" strokeWidth={2} />
              </span>
              <span className="grid size-[max(18px,2.2cqw)] place-items-center rounded-[0.5cqw] bg-white/[0.08] text-white/55">
                <ArrowUp aria-hidden className="size-[max(10px,1.3cqw)]" strokeWidth={2} />
              </span>
            </div>
          </motion.div>

          <motion.div {...rise(0.3)} className="mt-[1.4cqw] flex items-center justify-between text-[clamp(9px,1.3cqw,11px)] text-white/60">
            <span className="inline-flex items-center gap-[0.6cqw]">
              <span className="grid size-[max(14px,1.6cqw)] place-items-center rounded-[0.35cqw] bg-white/[0.08] text-[0.8em] text-white/70">
                J
              </span>
              john
              <ChevronDown aria-hidden className="size-[max(9px,1cqw)]" strokeWidth={2} />
            </span>
            <span className="font-mono">/home/john</span>
          </motion.div>
        </div>
      </div>
    </div>
  )
}

/** The rounded session lattice behind the window, faded at the edges. */
function SessionGrid() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_28%_42%,#000_15%,transparent_78%)]"
    >
      <svg
        className="size-full"
        viewBox="0 0 320 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
      >
        <defs>
          <pattern id="orlon-code-cell" width="16" height="16" patternUnits="userSpaceOnUse">
            <rect
              x="1.75"
              y="1.75"
              width="11"
              height="11"
              rx="3"
              fill="none"
              stroke="rgba(255,255,255,0.045)"
              strokeWidth="0.5"
            />
            <circle cx="7.25" cy="7.25" r="0.4" fill="rgba(255,255,255,0.09)" />
          </pattern>
        </defs>
        <rect width="320" height="180" fill="url(#orlon-code-cell)" />
      </svg>
    </div>
  )
}
