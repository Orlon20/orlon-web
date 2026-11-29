"use client"

import {
  COMPOSER_ACTIONS,
  COMPOSER_MAX_WIDTH,
  COMPOSER_SURFACE,
  COMPOSER_TEXTAREA,
} from "@/app/components/chat-input/composer-styles"
import {
  CompassIcon,
  ShapesIcon,
  SquarePenIcon,
} from "@/app/components/layout/sidebar/nav-icons"
import { OrlonIcon } from "@/components/icons/orlon"
import { EASE_STANDARD } from "@/lib/motion"
import { cn } from "@/lib/utils"
import {
  ArrowUp,
  ChevronDown,
  Copy,
  Plus,
  RotateCcw,
  Search,
  SquareTerminal,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react"
import { motion, useInView, useReducedMotion } from "motion/react"
import { useRef } from "react"

/**
 * The Orlon chat screen, drawn in HTML with the app's own classes.
 *
 * The sidebar is the collapsed rail, which is the state the app opens in, and
 * the conversation plays in once the frame is on screen: the question lands,
 * then the answer arrives in blocks, so the preview reads as a session that is
 * actually running rather than a still of one.
 */
const ANSWER = [
  {
    title: "Orbital altitude is far closer to Earth (≤ 2,000 km).",
    body: "LEO satellites orbit at 300–2,000 km, so the signal crosses a few hundred kilometres rather than the 35,000 km of a geostationary link.",
  },
  {
    title: "Faster orbital speed and shorter ground-station visibility.",
    body: "A pass lasts 20–30 minutes, so a dense network of ground stations keeps the link continuous and the delay close to the distance travelled.",
  },
  {
    title: "Lower signal-path delay for most applications.",
    body: "Round-trip time falls below 100 ms, where geostationary links sit near 500 ms and cannot serve live video, trading, or remote control.",
  },
]

const list = {
  hidden: {},
  show: { transition: { staggerChildren: 0.4, delayChildren: 0.5 } },
}

const item = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE_STANDARD } },
}

function CompactRail() {
  const button =
    "text-foreground/85 hover:bg-accent grid size-10 place-items-center rounded-[10px] transition-colors duration-(--duration-hover) ease-standard [&>svg]:size-[18px] [&>svg]:shrink-0"
  return (
    <aside className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-border/60 bg-sidebar py-2">
      <span className="mb-1 grid size-10 place-items-center">
        <OrlonIcon className="h-auto w-[22px]" />
      </span>
      <span className={cn(button, "bg-selected text-foreground [&>svg]:text-foreground")}>
        <SquarePenIcon strokeWidth={1.8} />
      </span>
      <span className={button}>
        <CompassIcon strokeWidth={1.8} />
      </span>
      <span className={button}>
        <SquareTerminal strokeWidth={1.8} />
      </span>
      <span className={button}>
        <ShapesIcon strokeWidth={1.8} />
      </span>
      <span className="mt-auto grid size-9 place-items-center rounded-full border border-border bg-card text-[11px] font-medium">
        G
      </span>
    </aside>
  )
}

export function ChatWindow({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.35 })
  const reduce = useReducedMotion()
  const playing = inView || reduce

  return (
    <div
      ref={ref}
      className={cn(
        // Pinned to the app's default theme (amoled), never the reader's theme.
        // A screen, not a poster: portrait on a phone, then the monitor ratio.
        "amoled flex h-[440px] w-full overflow-hidden bg-background text-foreground sm:aspect-[16/11] sm:h-auto sm:max-h-[620px]",
        className
      )}
    >
      <CompactRail />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center justify-between px-4">
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-[0.8125rem] font-medium text-foreground/85">
            <OrlonIcon className="h-auto w-4" />
            Orlon
            <ChevronDown className="text-muted-icon size-3.5" strokeWidth={1.8} />
          </span>
          <span className="hidden items-center gap-1 sm:inline-flex">
            {[Copy, ThumbsUp, ThumbsDown, RotateCcw].map((Glyph, i) => (
              <span
                key={i}
                className="text-muted-icon hover:bg-accent grid size-7 place-items-center rounded-lg lg:size-8"
              >
                <Glyph className="size-4" strokeWidth={1.8} />
              </span>
            ))}
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden px-4 [mask-image:linear-gradient(to_bottom,#000_80%,transparent)] sm:px-6">
          <div className="mx-auto flex h-full w-full max-w-[46rem] flex-col">
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={playing ? { opacity: 1, y: 0 } : undefined}
              transition={{ duration: 0.4, ease: EASE_STANDARD }}
              className="mt-2 ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-card px-3.5 py-2.5 text-[13px] leading-[1.5] text-foreground sm:text-[14px] lg:text-[0.9375rem]"
            >
              Why is low-Earth orbit latency lower than geostationary?
            </motion.div>

            <motion.div
              variants={list}
              initial={reduce ? false : "hidden"}
              animate={playing ? "show" : undefined}
              className="mt-4 space-y-2.5 lg:mt-5 lg:space-y-3"
            >
              <motion.p
                variants={item}
                className="text-[13px] leading-[1.6] text-foreground sm:text-[14px] lg:text-[0.9375rem] lg:leading-[1.65]"
              >
                Low-Earth Orbit (LEO) reduces satellite-to-ground latency
                because:
              </motion.p>
              <ol className="space-y-2.5 text-[13px] leading-[1.6] text-muted-foreground lg:space-y-3 lg:text-[0.9375rem] lg:leading-[1.65]">
                {ANSWER.map((entry, i) => (
                  <motion.li
                    key={entry.title}
                    variants={item}
                    className={cn("flex gap-2.5", i === 1 && "hidden sm:flex", i === 2 && "hidden lg:flex")}
                  >
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {i + 1}.
                    </span>
                    <span>
                      <span className="block font-medium text-foreground">
                        {entry.title}
                      </span>
                      <span className="mt-0.5 block">{entry.body}</span>
                    </span>
                  </motion.li>
                ))}
              </ol>
              <motion.div variants={item} className="flex items-center gap-1.5 pt-1">
                <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border px-2.5 text-[11px] font-medium text-muted-foreground">
                  <Search className="size-3" strokeWidth={1.8} />1 source
                </span>
                <span className="text-muted-icon hover:bg-accent grid size-7 place-items-center rounded-full">
                  <Copy className="size-3.5" strokeWidth={1.8} />
                </span>
              </motion.div>
            </motion.div>
          </div>
        </div>

        <div className="shrink-0 px-3 pt-2 pb-2 sm:px-6">
          <div
            className={cn(
              COMPOSER_SURFACE,
              COMPOSER_MAX_WIDTH,
              "mx-auto rounded-2xl md:min-h-[104px] md:rounded-3xl"
            )}
          >
            <div className={cn(COMPOSER_TEXTAREA, "pr-4 text-muted-foreground")}>
              Ask anything
            </div>
            <div className={cn("flex items-center", COMPOSER_ACTIONS)}>
              <span className="text-muted-icon hover:bg-accent grid size-8 place-items-center rounded-full">
                <Plus className="size-4" strokeWidth={1.8} />
              </span>
              <span className="ml-auto inline-flex items-center gap-1.5">
                <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border/70 px-2.5 text-[0.8125rem] font-medium">
                  <OrlonIcon className="h-auto w-3.5" />
                  Orlon
                  <ChevronDown className="text-muted-icon size-3" strokeWidth={1.8} />
                </span>
                <span className="grid size-9 place-items-center rounded-full bg-accent text-muted-foreground">
                  <ArrowUp className="size-4" strokeWidth={1.8} />
                </span>
              </span>
            </div>
          </div>
          <p className="mx-auto mt-2 max-w-[760px] text-center text-[11px] leading-4 text-muted-foreground">
            Orlon can make mistakes. Verify important information.
          </p>
        </div>
      </div>
    </div>
  )
}
