"use client"

import { CODE_BUILDS, desktopPlatform } from "@/lib/code-platform"
import { EASE_STANDARD } from "@/lib/motion"
import { useCodeRelease } from "@/lib/use-code-release"
import { cn } from "@/lib/utils"
import { ArrowDownToLine, ArrowUpRight, X } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import Image from "next/image"
import Link from "next/link"
import { useSyncExternalStore } from "react"

const DISMISSED = "orlon:code-card-dismissed"
const listeners = new Set<() => void>()
let memoryDismissed = false
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  window.addEventListener("storage", fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener("storage", fn)
  }
}
const readDismissed = () => {
  if (memoryDismissed) return true
  try {
    return localStorage.getItem(DISMISSED) === "1"
  } catch {
    return memoryDismissed
  }
}
const noopSubscribe = () => () => {}

/**
 * Introduces Orlon Code under the home composer, on desktop only: one quiet
 * card with the app, its version and a download for the visitor's system.
 * Dismissing it keeps it hidden in this browser.
 */
export function CodeReleaseCard({ className }: { className?: string }) {
  const reduce = useReducedMotion()
  // Hidden until the browser says otherwise, so the server render never
  // flashes a card that was already dismissed.
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => true)
  const platform = useSyncExternalStore(
    noopSubscribe,
    desktopPlatform,
    () => null
  )
  const release = useCodeRelease(!dismissed)
  if (dismissed) return null

  const build = CODE_BUILDS.find((b) => b.id === platform) ?? null
  const version = release?.version ? ` ${release.version}` : ""

  const dismiss = () => {
    memoryDismissed = true
    try {
      localStorage.setItem(DISMISSED, "1")
    } catch {
      /* private mode: hidden for this visit via memoryDismissed */
    }
    listeners.forEach((fn) => fn())
  }

  return (
    <motion.aside
      aria-label="Orlon Code"
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EASE_STANDARD, delay: 0.15 }}
      className={cn(
        "group/code bg-card border-border relative mx-auto hidden w-full items-center gap-3.5 rounded-2xl border py-3 pr-3 pl-3.5 md:flex",
        className
      )}
    >
      <Image
        src="/orlon-code-icon.png"
        alt=""
        width={40}
        height={40}
        className="size-10 shrink-0 rounded-[11px]"
      />
      <div className="min-w-0 flex-1">
        <p className="text-foreground flex items-baseline gap-2 text-sm leading-5 font-medium whitespace-nowrap">
          Orlon Code{version}
          <span className="text-muted-foreground truncate text-xs font-normal">
            for Windows and Linux
          </span>
        </p>
        <p className="text-muted-foreground truncate text-[0.8125rem] leading-5">
          Ask for a change, then review the edits in your files
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {build ? (
          <a
            href={build.href}
            download={build.filename}
            className="bg-foreground text-background hover:bg-foreground/90 focus-visible:ring-ring ease-standard inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] active:scale-[0.98]"
          >
            <ArrowDownToLine className="size-3.5" strokeWidth={2} />
            Download
          </a>
        ) : null}
        <Link
          href="/home#orlon-code"
          className={cn(
            "text-foreground/80 hover:text-foreground hover:bg-accent focus-visible:ring-ring ease-standard inline-flex h-8 items-center gap-1 rounded-full px-3 text-[0.8125rem] font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]",
            !build && "border-border border"
          )}
        >
          Learn more
          <ArrowUpRight className="size-3.5" strokeWidth={1.8} />
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Hide Orlon Code"
          className="text-muted-icon hover:text-foreground hover:bg-accent focus-visible:ring-ring ease-standard grid size-8 place-items-center rounded-full transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
        >
          <X className="size-3.5" strokeWidth={1.8} />
        </button>
      </div>
    </motion.aside>
  )
}
