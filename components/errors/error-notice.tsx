"use client"

import { Button } from "@/components/ui/button"
import type { NormalizedError } from "@/lib/errors"
import { cn } from "@/lib/utils"
import {
  Blocks,
  CircleAlert,
  Cpu,
  FileWarning,
  Gauge,
  ImageOff,
  Loader2,
  LogIn,
  MessageSquareDashed,
  Paperclip,
  RotateCcw,
  ServerCrash,
  Timer,
  WifiOff,
} from "lucide-react"
import { motion } from "motion/react"
import { useEffect, useState, type ReactNode } from "react"

const ICONS = {
  apps: Blocks,
  rate_limit: Timer,
  provider: ServerCrash,
  model: Cpu,
  connection: WifiOff,
  usage: Gauge,
  empty: MessageSquareDashed,
  image: ImageOff,
  auth: LogIn,
  attachment: Paperclip,
  context: FileWarning,
  too_long: FileWarning,
  unknown: CircleAlert,
} as const

function secondsLeft(ms: number) {
  return Math.max(0, Math.ceil(ms / 1000))
}

/**
 * The single compact error surface used across Orlon. It shows only the
 * normalized explanation and a recovery action; technical references stay
 * in server logs.
 */
export function ErrorNotice({
  error,
  onRetry,
  retrying = false,
  onDismiss,
  action,
  className,
}: {
  error: NormalizedError
  onRetry?: () => void
  retrying?: boolean
  onDismiss?: () => void
  action?: ReactNode
  className?: string
}) {
  const Icon = ICONS[error.category] ?? CircleAlert
  const [remaining, setRemaining] = useState(error.retryAfterMs)

  useEffect(() => {
    setRemaining(error.retryAfterMs)
    if (error.retryAfterMs <= 0) return
    const end = Date.now() + error.retryAfterMs
    const timer = window.setInterval(() => {
      const left = Math.max(0, end - Date.now())
      setRemaining(left)
      if (left === 0) window.clearInterval(timer)
    }, 500)
    return () => window.clearInterval(timer)
  }, [error.requestId, error.retryAfterMs])

  const canRetry = Boolean(onRetry) && remaining <= 0 && !retrying
  const retryLabel =
    remaining > 0
      ? `Try again in ${secondsLeft(remaining)}s`
      : retrying
        ? "Retrying…"
        : "Try again"

  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className={cn(
        "border-border/65 bg-card/85 flex items-start gap-3 rounded-2xl border p-3.5 shadow-[0_2px_10px_rgba(0,0,0,0.08)] backdrop-blur-md sm:p-4",
        className
      )}
    >
      <span className="bg-muted/70 border-border/50 text-muted-foreground grid size-8.5 shrink-0 place-items-center rounded-xl border">
        <Icon className="size-4" strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-foreground text-[13.5px] leading-snug font-semibold tracking-tight">
          {error.title}
        </p>
        <p className="text-muted-foreground mt-1 text-[13px] leading-relaxed text-pretty">
          {error.message}
        </p>

        {(onRetry || action || onDismiss || error.reference) && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {onRetry && (
              <Button
                type="button"
                size="sm"
                className="min-h-8 rounded-full px-3.5 text-xs font-medium pointer-coarse:min-h-11"
                onClick={onRetry}
                disabled={!canRetry}
              >
                {retrying && remaining <= 0 ? (
                  <Loader2 className="size-3.5 animate-spin" strokeWidth={1.8} />
                ) : (
                  <RotateCcw className="size-3" strokeWidth={2} />
                )}
                {retryLabel}
              </Button>
            )}
            {action}
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                className="text-muted-foreground hover:bg-muted/70 hover:text-foreground focus-visible:ring-ring inline-flex min-h-8 items-center rounded-full px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11"
              >
                Dismiss
              </button>
            )}
            {error.reference && (
              <span className="text-muted-foreground/70 ml-auto font-mono text-[11px] tracking-wide select-all">
                {error.reference}
              </span>
            )}
          </div>
        )}
      </div>
    </motion.div>
  )
}
