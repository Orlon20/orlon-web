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
import { findUsageModel, UsageMakerIcon, UsageMakerIcons } from "@/components/common/usage-maker-icons"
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
  const totalMinutes = Math.ceil(ms / 60_000)
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  if (days > 0) return `Resets in ${days}d${hours ? ` ${hours}h` : ""}`
  if (hours > 0) return `Resets in ${hours}h`
  return `Resets in ${Math.max(1, Math.min(59, totalMinutes))} min`
}

/** Remaining share of a period, matching the percentage the app shows ("0% left"). */
function leftPercent(period: UsagePeriod) {
  if (!period.known || period.percent === null) return null
  const used = Math.min(100, Math.max(0, Math.round(period.percent)))
  return 100 - used
}

function Meter({
  label,
  name = label,
  period,
  count = false,
  trailing,
}: {
  label: string
  name?: string
  period: UsagePeriod
  count?: boolean
  trailing?: React.ReactNode
}) {
  const left = leftPercent(period)
  const reset = left !== null ? resetText(period.resetsAt) : null
  const countText =
    count && period.spent !== null && period.limit !== null && period.limit > 0
      ? `${period.spent.toLocaleString()} of ${period.limit.toLocaleString()} used`
      : null

  return (
    <div className={cn(SETTINGS_CARD, "grid min-w-0 content-start gap-2 p-3 sm:p-4")}>
      <div className={cn("flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1", !count && "@min-[32rem]/usage:block")}>
        <p className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-sm">
          <span className="min-w-0 truncate">{label}</span>
          {trailing}
        </p>
        <p className={cn("text-foreground flex min-w-0 items-baseline gap-1.5 text-lg leading-6 font-medium tabular-nums", !count && "@min-[32rem]/usage:mt-1")}>
          {left !== null ? (
            <>
              {left}%
              <span className="text-muted-foreground text-xs font-normal">left</span>
            </>
          ) : (
            <span className="text-muted-foreground text-sm">Unavailable</span>
          )}
        </p>
      </div>
      {left !== null && (
        <div
          className="bg-muted h-1.5 overflow-hidden rounded-full"
          role="progressbar"
          aria-label={`${name} left`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={left}
          aria-valuetext={`${left}% left`}
        >
          <div
            className={cn(
              "ease-standard h-full rounded-full transition-transform duration-300 motion-reduce:transition-none",
              left <= 10 ? "bg-destructive" : left <= 30 ? "bg-warning" : "bg-accent-brand/75"
            )}
            style={{ transform: `scaleX(${left / 100})`, transformOrigin: "left" }}
          />
        </div>
      )}
      {(reset || countText) && (
        <p className="text-muted-foreground flex flex-wrap gap-x-2 text-xs">
          {reset && <span>{reset}</span>}
          {countText && <span>{countText}</span>}
        </p>
      )}
    </div>
  )
}

type DailyLine = {
  key: string
  label: string
  period: UsagePeriod
  count?: boolean
  trailing?: React.ReactNode
}

/**
 * One daily summary bar: the shared allowance, images and 3D builds all reset
 * together, so they share a single meter (whichever has the least left) with a
 * compact breakdown of each allowance under it.
 */
function DailyUsageCard({
  lines,
}: {
  lines: DailyLine[]
}) {
  const known = lines
    .map((line) => ({ ...line, left: leftPercent(line.period) }))
    .filter((line): line is DailyLine & { left: number } => line.left !== null)
  const combined = known.length
    ? Math.min(...known.map((line) => line.left))
    : null
  const reset = resetText(
    known
      .map((line) => line.period.resetsAt)
      .filter((value): value is number => value !== null)
      .sort((a, b) => a - b)[0] ?? null
  )

  return (
    <div className={cn(SETTINGS_CARD, "grid min-w-0 content-start gap-2 p-3 sm:p-4")}>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <p className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-sm">
          <span className="min-w-0 truncate">Daily usage</span>
        </p>
        <p className="text-foreground flex min-w-0 items-baseline gap-1.5 text-lg leading-6 font-medium tabular-nums">
          {combined !== null ? (
            <>
              {combined}%
              <span className="text-muted-foreground text-xs font-normal">left</span>
            </>
          ) : (
            <span className="text-muted-foreground text-sm">Unavailable</span>
          )}
        </p>
      </div>
      {combined !== null && (
        <div
          className="bg-muted h-1.5 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Daily usage left"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={combined}
          aria-valuetext={`${combined}% left`}
        >
          <div
            className={cn(
              "ease-standard h-full rounded-full transition-transform duration-300 motion-reduce:transition-none",
              combined <= 10 ? "bg-destructive" : combined <= 30 ? "bg-warning" : "bg-accent-brand/75"
            )}
            style={{ transform: `scaleX(${combined / 100})`, transformOrigin: "left" }}
          />
        </div>
      )}
      {known.length > 0 && (
        <div className="divide-(--edge) mt-1 flex flex-col divide-y">
          {known.map((line) => {
            const countText =
              line.count &&
              line.period.spent !== null &&
              line.period.limit !== null &&
              line.period.limit > 0
                ? `${line.period.spent.toLocaleString()} of ${line.period.limit.toLocaleString()}`
                : null
            return (
              <div
                key={line.key}
                className="flex min-w-0 items-baseline justify-between gap-x-3 py-1.5 text-xs"
              >
                <span className="text-muted-foreground flex min-w-0 items-center gap-1.5">
                  <span className="min-w-0 truncate">{line.label}</span>
                  {line.trailing}
                </span>
                <span className="text-foreground shrink-0 tabular-nums">
                  {line.left}% left
                  {countText && (
                    <span className="text-muted-foreground"> · {countText}</span>
                  )}
                </span>
              </div>
            )
          })}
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
        title: "Your shared daily allowance was restored.",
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
  const promos = (data.promoModels ?? []).filter((promo) => shown(promo))

  return (
    <div className="@container/usage flex flex-col gap-6 pb-8">
      {promos.length > 0 && (
        <Group label="Promotional models" className="overflow-visible border-0 bg-transparent">
          <div className="grid gap-2 @min-[32rem]/usage:grid-cols-2">
            {promos.map((promo) => {
              const model = findUsageModel(data.availableModels, promo)
              return (
                <Meter
                  key={promo.id}
                  label={promo.name}
                  name={`${promo.name} promotional allowance`}
                  period={promo}
                  trailing={
                    model && (
                      <UsageMakerIcon maker={model.maker} name={model.makerName} />
                    )
                  }
                />
              )
            })}
          </div>
        </Group>
      )}

      <Group
        label={signedIn ? "Daily usage" : "Guest daily usage"}
        index={promos.length > 0 ? 1 : 0}
        className="overflow-visible border-0 bg-transparent"
      >
        <DailyUsageCard
          lines={[
            {
              key: "shared",
              label: "Shared allowance",
              period: data.day,
              trailing: <UsageMakerIcons models={data.availableModels} />,
            },
            ...(shown(pictures)
              ? [
                  {
                    key: "images",
                    label: `Images ${picturesLabel.toLowerCase()}`,
                    period: pictures,
                    count: true,
                  },
                ]
              : []),
            ...(shown(data.models3d?.high)
              ? [
                  {
                    key: "3d-high",
                    label: "High quality 3D today",
                    period: data.models3d!.high,
                    count: true,
                  },
                ]
              : []),
            ...(shown(data.models3d?.drafts)
              ? [
                  {
                    key: "3d-drafts",
                    label: "3D drafts today",
                    period: data.models3d!.drafts,
                    count: true,
                  },
                ]
              : []),
          ]}
        />
      </Group>

      {signedIn && data.streak && (
        <Group label="Daily streak" index={2}>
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

      {showBank && (
        <Group label="Banked resets" index={3}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4">
            <div className="min-w-0">
              <p className="text-base font-medium tabular-nums">
                {data.bankedResets.toLocaleString()} available
              </p>
              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Each reset restores your shared daily allowance.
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
