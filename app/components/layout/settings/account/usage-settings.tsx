"use client"

import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { fetchClient } from "@/lib/fetch"
import {
  useOrlonAccount,
  useOrlonUsage,
  type UsagePeriod,
} from "@/lib/orlon/account-provider"
import { cn } from "@/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowRight, Loader2 } from "lucide-react"
import Link from "next/link"
import { useRef, useState } from "react"
import { Group, SETTINGS_ACTION, SETTINGS_CARD, SettingsSkeleton, SettingsUnavailable } from "./shared"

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

function Meter({
  label,
  name = label,
  period,
  count = false,
}: {
  label: string
  name?: string
  period: UsagePeriod
  count?: boolean
}) {
  const percent = period.known && period.percent !== null
    ? Math.min(100, Math.max(0, Math.round(period.percent)))
    : null
  const total = percent === null ? null
    : count && period.spent !== null && period.limit !== null && period.limit > 0
      ? `${period.spent.toLocaleString()} of ${period.limit.toLocaleString()}`
      : `${percent}%`
  const reset = percent !== null ? resetText(period.resetsAt) : null

  return (
    <div className={cn(SETTINGS_CARD, "grid min-w-0 content-start gap-2 p-3 sm:p-4")}>
      <div className={cn("flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1", !count && "@min-[32rem]/usage:block")}>
        <p className="text-muted-foreground text-sm">{label}</p>
        <p className={cn("text-foreground flex min-w-0 items-baseline gap-1.5 text-lg leading-6 font-medium tabular-nums", !count && "@min-[32rem]/usage:mt-1")}>
          {total ?? <span className="text-muted-foreground text-sm">Unavailable</span>}
          {total && <span className="text-muted-foreground text-xs font-normal">used</span>}
        </p>
      </div>
      {percent !== null && (
        <div
          className="bg-muted h-1.5 overflow-hidden rounded-full"
          role="progressbar"
          aria-label={`${name} usage`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${total} used`}
        >
          <div
            className={cn(
              "ease-standard h-full rounded-full transition-transform duration-300 motion-reduce:transition-none",
              percent >= 90 ? "bg-destructive" : percent >= 70 ? "bg-warning" : "bg-accent-brand/75"
            )}
            style={{ transform: `scaleX(${percent / 100})`, transformOrigin: "left" }}
          />
        </div>
      )}
      {reset && <p className="text-muted-foreground text-xs">{reset}</p>}
    </div>
  )
}

/** Live allowances from Orlon; rows the server doesn't report are omitted. */
export function UsageSettings({ onNavigate }: { onNavigate: () => void }) {
  const { account } = useOrlonAccount()
  const { data, isLoading, isFetching, refetch } = useOrlonUsage(true)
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
      <SettingsUnavailable
        title="Usage is unavailable"
        body="Try again to check your current allowances."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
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
    <div className="@container/usage flex flex-col gap-6 pb-8">
      <Group label={signedIn ? "Chat" : "Guest allowance"} className="overflow-visible border-0 bg-transparent">
        <div className="grid gap-2 @min-[32rem]/usage:grid-cols-3">
          <Meter label="Today" period={data.day} />
          <Meter label="This week" period={data.week} />
          <Meter label="This month" period={data.month} />
        </div>
      </Group>

      {signedIn && data.streak && (
        <Group label="Daily streak" index={1}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
            <p className="text-sm font-medium tabular-nums">
              {data.streak.current} {data.streak.current === 1 ? "day" : "days"}
            </p>
            {data.streak.best > 0 && (
              <p className="text-muted-foreground text-xs tabular-nums">
                Best {data.streak.best} {data.streak.best === 1 ? "day" : "days"}
              </p>
            )}
            <p className="text-muted-foreground basis-full text-xs">
              Get a reply in Orlon Chat or Code to count today.
            </p>
          </div>
        </Group>
      )}

      {shown(pictures) && (
        <Group label="Images" index={1} className="overflow-visible border-0 bg-transparent">
          <Meter label={picturesLabel} name={`Images ${picturesLabel.toLowerCase()}`} period={pictures} count />
        </Group>
      )}

      {(shown(data.models3d?.high) || shown(data.models3d?.drafts)) && (
        <Group label="3D models" index={2} className="overflow-visible border-0 bg-transparent">
          <div className="grid gap-2 @min-[32rem]/usage:grid-cols-2">
            {shown(data.models3d?.high) && (
              <Meter label="High quality today" name="High quality 3D models today" period={data.models3d!.high} count />
            )}
            {shown(data.models3d?.drafts) && (
              <Meter label="Drafts today" name="3D drafts today" period={data.models3d!.drafts} count />
            )}
          </div>
        </Group>
      )}

      {showBank && (
        <Group label="Banked resets" index={3}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4">
            <div className="min-w-0">
              <p className="text-base font-medium tabular-nums">
                {data.bankedResets.toLocaleString()} available
              </p>
              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Each reset restores your daily and weekly allowances.
              </p>
            </div>
            {canRedeem && !confirming && (
              <Button size="sm" variant="outline" className={SETTINGS_ACTION} onClick={() => setConfirming(true)}>
                Use a reset
              </Button>
            )}
          </div>
          {confirming && canRedeem && (
            <div className="bg-muted/30 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
              <p className="text-sm">Use 1 reset now?</p>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" className={SETTINGS_ACTION} onClick={() => setConfirming(false)} disabled={redeeming}>
                  Cancel
                </Button>
                <Button size="sm" className={SETTINGS_ACTION} onClick={redeem} disabled={redeeming} aria-busy={redeeming}>
                  {redeeming && <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
                  {redeeming ? "Resetting…" : "Use 1 reset"}
                </Button>
              </div>
            </div>
          )}
        </Group>
      )}

      <Link
        href="/upgrade"
        onNavigate={onNavigate}
        className={cn(
          SETTINGS_CARD,
          "hover:bg-accent focus-visible:ring-ring flex min-h-12 items-center justify-between gap-3 px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset"
        )}
      >
        Compare plans
        <ArrowRight aria-hidden className="text-muted-icon size-4" strokeWidth={1.8} />
      </Link>
    </div>
  )
}
