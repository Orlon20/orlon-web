"use client"

import { Button } from "@/components/ui/button"
import { AdminClientError, signOutAdmin } from "@/lib/admin/client"
import { cn } from "@/lib/utils"
import { CircleAlert, Loader2, RefreshCw } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"

export function AdminSkeleton({
  className,
  rows = 3,
}: {
  className?: string
  rows?: number
}) {
  return (
    <div className={cn("space-y-2.5", className)} aria-busy="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="border-border/60 bg-card skeleton-in h-16 rounded-2xl border shadow-xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.045)]"
        />
      ))}
    </div>
  )
}

export function AdminQueryError({
  error,
  onRetry,
}: {
  error: unknown
  onRetry?: () => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const status = error instanceof AdminClientError ? error.status : 0
  const message =
    error instanceof Error ? error.message : "The admin API couldn’t load this."

  const verifyAgain = async () => {
    setBusy(true)
    try {
      await signOutAdmin()
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="border-border/60 bg-card flex items-start gap-3 rounded-2xl border p-4 shadow-xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_4px_20px_-6px_rgba(0,0,0,0.45)]">
      <span className="bg-muted text-muted-foreground grid size-8 shrink-0 place-items-center rounded-lg">
        <CircleAlert className="size-4" strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-medium">
          {status === 401
            ? "Admin session ended"
            : status === 403
              ? "Access not available"
              : "Couldn’t load this"}
        </p>
        <p className="text-muted-foreground mt-0.5 text-[10px] leading-4">
          {message}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {status === 401 ? (
            <Button
              size="sm"
              className="h-8 rounded-full px-3 text-[10px]"
              onClick={verifyAgain}
              disabled={busy}
            >
              {busy && <Loader2 className="size-3.5 animate-spin" />}
              Verify again
            </Button>
          ) : onRetry ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-full px-3 text-[10px]"
              onClick={onRetry}
            >
              <RefreshCw className="size-3.5" strokeWidth={1.8} />
              Try again
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export function AdminEmpty({
  title,
  detail,
  icon: Icon,
}: {
  title: string
  detail?: string
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>
}) {
  return (
    <div className="border-border/60 bg-card flex flex-col items-center rounded-lg border px-6 py-8 text-center">
      <span className="bg-muted text-muted-foreground grid size-9 place-items-center rounded-lg">
        <Icon className="size-4" strokeWidth={1.8} />
      </span>
      <p className="mt-2.5 text-[12px] font-medium">{title}</p>
      {detail && (
        <p className="text-muted-foreground mt-1 max-w-sm text-[10px] leading-4">
          {detail}
        </p>
      )}
    </div>
  )
}
