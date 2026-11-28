"use client"

import { Button } from "@/components/ui/button"
import type { NormalizedError } from "@/lib/errors"
import { cn } from "@/lib/utils"
import {
  CircleAlert,
  Cpu,
  FileWarning,
  Gauge,
  ImageOff,
  Loader2,
  LogIn,
  MessageSquareDashed,
  Paperclip,
  ServerCrash,
  Timer,
  WifiOff,
} from "lucide-react"
import { motion } from "motion/react"
import { useEffect, useState, type ReactNode } from "react"

const ICONS = {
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
        "border-border/60 bg-card flex items-start gap-3 rounded-xl border p-3",
        className
      )}
    >
      <span className="bg-muted text-muted-foreground grid size-8 shrink-0 place-items-center rounded-full">
        <Icon className="size-4" strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{error.title}</p>
        <p className="text-muted-foreground mt-0.5 text-[13px] leading-5 text-pretty">
          {error.message}
        </p>
        {error.reference && (
          <p className="text-muted-foreground/65 mt-1 font-mono text-[10px] leading-4">
            Reference {error.reference}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-2">
          {onRetry && (
            <Button
              type="button"
              size="sm"
              className="h-7 rounded-full px-3 text-xs max-md:h-9 max-md:px-4"
              onClick={onRetry}
              disabled={!canRetry}
            >
              {retrying && remaining <= 0 ? (
                <Loader2 className="size-3.5 animate-spin" strokeWidth={1.8} />
              ) : null}
              {retryLabel}
            </Button>
          )}
          {action}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex h-7 items-center rounded-full px-2 text-xs transition-colors outline-none focus-visible:ring-[3px] max-md:h-9 max-md:px-3"
            >
              Dismiss
            </button>
          )}
        </div>
      </div>
    </motion.div>
  )
}
