"use client"

import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { fetchClient } from "@/lib/fetch"
import { EASE_STANDARD } from "@/lib/motion"
import {
  useOrlonAccount,
  useOrlonUsage,
  type UsagePeriod,
} from "@/lib/orlon/account-provider"
import { cn } from "@/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowRight, Loader2, RotateCcw } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import Link from "next/link"
import { useRef, useState } from "react"
import { Group, SettingsSkeleton } from "./shared"

const shown = (period: UsagePeriod | undefined) => Boolean(period?.known)

function resetText(resetsAt: number | null) {
  if (!resetsAt) return null
  const ms = resetsAt * (resetsAt < 1e12 ? 1000 : 1) - Date.now()
  if (ms <= 0) return "Resets soon"
  const hours = Math.round(ms / 3_600_000)
  if (hours < 1) return `Resets in ${Math.max(1, Math.round(ms / 60_000))} min`
  if (hours < 48) return `Resets in ${hours} h`
  return `Resets in ${Math.round(hours / 24)} days`
}

/** One allowance: label, how much is used, a bar that fills on open. */
function Meter({
  label,
  period,
  index,
  count = false,
}: {
  label: string
  period: UsagePeriod
  index: number
  count?: boolean
}) {
  const reduce = useReducedMotion()
  const percent =
    period.known && period.percent !== null
      ? Math.min(100, Math.max(0, Math.round(period.percent)))
      : null
  const reset = percent !== null ? resetText(period.resetsAt) : null
  return (
    <div className="flex flex-col gap-2 px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px]">{label}</span>
        <span className="text-muted-foreground text-sm tabular-nums">
          {percent === null
            ? "Unavailable"
            : count && period.spent !== null && period.limit !== null && period.limit > 0
              ? `${period.spent.toLocaleString()} of ${period.limit.toLocaleString()} used`
              : `${percent}% used`}
        </span>
      </div>
      <div
        className="bg-muted h-2 overflow-hidden rounded-full"
        role="progressbar"
        aria-label={`${label} usage`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
      >
        <motion.div
          className={cn(
            "h-full rounded-full",
            percent !== null && percent >= 90
              ? "bg-destructive"
              : percent !== null && percent >= 70
                ? "bg-warning"
                : "bg-foreground/75"
          )}
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${percent ?? 0}%` }}
          transition={{
            duration: 0.7,
            ease: EASE_STANDARD,
            delay: 0.1 + index * 0.06,
          }}
        />
      </div>
      {reset && <span className="text-muted-foreground text-xs">{reset}</span>}
    </div>
  )
}

/** Live allowances from Orlon; rows the server doesn't report are omitted. */
export function UsageSettings({ onNavigate }: { onNavigate: () => void }) {
  const { account } = useOrlonAccount()
  const { data, isLoading } = useOrlonUsage(true)
  const showSkeleton = useDelayedLoading(isLoading)
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const [redeeming, setRedeeming] = useState(false)
  const redemptionId = useRef<string | null>(null)
  const signedIn = account.state === "signedIn"

  if (isLoading) {
    return showSkeleton ? (
      <SettingsSkeleton rows={3} />
    ) : (
      <div className="min-h-24" aria-busy="true" />
    )
  }
  if (!data) {
    return (
      <p className="text-muted-foreground text-sm">
        Usage isn&apos;t available right now. Try again in a moment.
      </p>
    )
  }

  const showBank = signedIn && data.signedIn
  const canRedeem = showBank && data.bankedResets > 0

  const redeem = async () => {
    if (redeeming || !canRedeem) return
    setRedeeming(true)
    try {
      redemptionId.current ??= crypto.randomUUID()
      const response = await fetchClient("/api/orlon/usage/redeem", {
        method: "POST",
        headers: { "Idempotency-Key": redemptionId.current },
      })
      if (!response.ok) {
        if (response.status === 409) {
          redemptionId.current = null
          await queryClient.invalidateQueries({ queryKey: ["orlon-usage"] })
        }
        const body = await response.json().catch(() => null)
        throw new Error(body?.error || "Couldn't use a reset right now.")
      }
      redemptionId.current = null
      await queryClient.invalidateQueries({ queryKey: ["orlon-usage"] })
      setConfirming(false)
      toast({
        title: "Your daily and weekly allowances were restored.",
        status: "success",
      })
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : "Couldn't use a reset.",
        status: "error",
      })
    } finally {
      setRedeeming(false)
    }
  }

  const pictures = shown(data.images.day) ? data.images.day : data.images.week
  const picturesLabel = shown(data.images.day) ? "Today" : "This week"

  return (
    <div className="flex flex-col gap-7 pb-8">
      <Group label={signedIn ? "Chat" : "Guest allowance"}>
        <Meter label="Today" period={data.day} index={0} />
        <Meter label="This week" period={data.week} index={1} />
        <Meter label="This month" period={data.month} index={2} />
      </Group>

      {shown(pictures) && (
        <Group label="Pictures" index={1}>
          <Meter label={picturesLabel} period={pictures} index={3} count />
        </Group>
      )}

      {showBank && (
        <Group
          label="Banked resets"
          index={2}
          footer="Each reset restores your daily and weekly allowances."
        >
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="flex items-center gap-3">
              <span className="bg-muted text-foreground/80 grid size-9 place-items-center rounded-xl">
                <RotateCcw className="size-[18px]" strokeWidth={1.8} />
              </span>
              <span>
                <span className="block text-[15px] tabular-nums">
                  {data.bankedResets.toLocaleString()} available
                </span>
              </span>
            </span>
            {canRedeem && !confirming && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-full"
                onClick={() => setConfirming(true)}
              >
                Use a reset
              </Button>
            )}
          </div>
          <AnimatePresence initial={false}>
            {confirming && canRedeem && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE_STANDARD }}
                className="overflow-hidden"
              >
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <p className="text-muted-foreground text-sm">
                    Use 1 reset now?
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full"
                      onClick={() => setConfirming(false)}
                      disabled={redeeming}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      className="min-w-24 rounded-full"
                      onClick={redeem}
                      disabled={redeeming}
                      aria-busy={redeeming}
                    >
                      {redeeming ? (
                        <Loader2
                          className="size-4 animate-spin"
                          strokeWidth={2}
                        />
                      ) : (
                        "Use 1 reset"
                      )}
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Group>
      )}

      <Group index={3}>
        <Link
          href="/upgrade"
          onNavigate={onNavigate}
          className="group/more hover:bg-accent flex min-h-12 items-center justify-between gap-3 px-4 text-[15px] transition-colors duration-(--duration-hover)"
        >
          <span>
            Need more room?{" "}
            <span className="text-muted-foreground">Compare plans</span>
          </span>
          <ArrowRight
            className="text-muted-icon size-4 transition-transform duration-(--duration-hover) group-hover/more:translate-x-0.5"
            strokeWidth={1.8}
          />
        </Link>
      </Group>
    </div>
  )
}
