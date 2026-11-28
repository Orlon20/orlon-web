"use client"

import { OrlonIcon } from "@/components/icons/orlon"
import { motion, useReducedMotion } from "motion/react"

/**
 * The 404 page, inside the normal app shell so the sidebar is right there.
 * A large, faint "404" sits behind the copy, with the mark above it. No
 * actions: the sidebar already offers New chat, Discover and the rest, and a
 * row of buttons here only repeats them.
 */
export function NotFoundView() {
  const reduce = useReducedMotion()

  return (
    <div className="relative flex h-full min-h-full flex-col items-center justify-center overflow-hidden px-5 py-20">
      <motion.span
        aria-hidden
        initial={reduce ? false : { opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="text-foreground/[0.04] pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[58%] text-[length:clamp(9rem,34vw,20rem)] leading-none font-semibold tracking-tighter tabular-nums select-none"
      >
        404
      </motion.span>

      <motion.div
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex flex-col items-center text-center"
      >
        <span className="bg-muted/70 text-foreground/80 mb-5 grid size-11 place-items-center rounded-2xl">
          <OrlonIcon className="h-[17px] w-auto" />
        </span>
        <h1 className="text-xl leading-7 font-medium tracking-tight md:text-[22px]">
          This page doesn’t exist
        </h1>
        <p className="text-muted-foreground mt-1.5 max-w-sm text-sm leading-6 text-balance">
          The link may be broken, or the page may have moved.
        </p>
      </motion.div>
    </div>
  )
}
