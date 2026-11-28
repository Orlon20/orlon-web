"use client"

import {
  EMPTY_PRIMARY,
  EMPTY_SECONDARY,
  EmptyState,
} from "@/app/components/layout/empty-state"
import { Compass, SquarePen, Unlink } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import Link from "next/link"

/**
 * The 404 page, inside the normal app shell so the sidebar is right there.
 * A large, faint "404" sits behind the shared empty state.
 */
export function NotFoundView() {
  const reduce = useReducedMotion()
  return (
    <div className="relative flex h-full min-h-full flex-col items-center justify-center overflow-hidden px-4 py-20">
      <motion.span
        aria-hidden
        initial={reduce ? false : { opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="text-foreground/[0.045] pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[62%] text-[length:clamp(9rem,34vw,20rem)] leading-none font-semibold tracking-tighter tabular-nums select-none"
      >
        404
      </motion.span>
      <EmptyState
        className="relative"
        icon={<Unlink strokeWidth={1.8} />}
        title="This page doesn't exist"
        description="The link may be broken, or the page may have moved. Start something new or browse what's out there."
      >
        <Link href="/" className={EMPTY_PRIMARY}>
          <SquarePen className="size-4" strokeWidth={1.8} />
          New chat
        </Link>
        <Link href="/discover" className={EMPTY_SECONDARY}>
          <Compass className="size-4" strokeWidth={1.8} />
          Discover
        </Link>
      </EmptyState>
    </div>
  )
}
