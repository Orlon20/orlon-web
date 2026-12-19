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
import { ArrowRight, Flame, Loader2, RotateCcw } from "lucide-react"
import Link from "next/link"
import { useRef, useState } from "react"
import {
  leftPercent,
  resetText,
  usageCountText,
  UsageMeterBar,
} from "../../account/usage-meter"
import {
  Group,
  SETTINGS_ACTION,
  SETTINGS_CARD,
  SETTINGS_PAGE,
  SettingsSkeleton,
  SettingsUnavailable,
} from "./shared"

const shown = (period: UsagePeriod | undefined) => Boolean(period?.known)

function PercentLeft({ left }: { left: number | null }) {
  if (left === null)
    return (
      <span className="text-muted-foreground shrink-0 text-sm">Unavailable</span>
    )
  return (
    <p className="text-foreground flex shrink-0 items-baseline gap-1 text-xl leading-none font-semibold tracking-tight tabular-nums">
      {left}
      <span className="text-muted-foreground text-[11px] font-medium tracking-normal">
        % left
      </span>
    </p>
  )
}

/** One allowance card: name, remaining share, meter and a quiet meta line. */
function UsageCard({
  label,
  name = label,
  left,
  trailing,
  meta,
  children,
}: {
  label: string
  name?: string
  left: number | null
  trailing?: React.ReactNode
  meta?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div className={cn(SETTINGS_CARD, "grid min-w-0 content-start gap-2.5 p-4")}>
      <div className="flex min-w-0 items-start justify-between gap-x-3 gap-y-1">
        <p className="text-muted-foreground flex min-w-0 items-center gap-1.5 pt-0.5 text-[13px] leading-5 font-medium">
          <span className="min-w-0 truncate">{label}</span>
          {trailing}
        </p>
        <PercentLeft left={left} />
      </div>
      {left !== null && <UsageMeterBar name={name} percent={left} />}
      {children}
      {meta && (
        <p className="text-muted-foreground flex flex-wrap gap-x-2 gap-y-0.5 text-xs leading-4">
          {meta}
        </p>
      )}
    </div>
  )
}

function Meter({
  label,
  name = label,
  period,
  count,
  trailing,
}: {
  label: string
  name?: string
  period: UsagePeriod
  /** True for a plain "x of y used", or a unit to label the count. */
  count?: boolean | string
  trailing?: React.ReactNode
}) {
  const left = leftPercent(period)
  const reset = left !== null ? resetText(period.resetsAt) : null
  const countText =
    left !== null && count
      ? usageCountText(period, typeof count === "string" ? count : undefined)
      : null
  const meta =
    reset || countText ? (
      <>
        {reset && <span>{reset}</span>}
        {countText && <span>{countText}</span>}
      </>
    ) : undefined
  return (
    <UsageCard
      label={label}
      name={name}
      left={left}
      trailing={trailing}
      meta={meta}
    />
  )
}

type DailyLine = {
  key: string
  label: string
  period: UsagePeriod
  count?: boolean | string
  trailing?: React.ReactNode
}

/**
 * One daily summary bar: the shared allowance, images and 3D builds all reset
 * together, so they share a single meter (whichever has the least left) with a
 * compact breakdown of each allowance under it.
 */
function DailyUsageCard({ lines }: { lines: DailyLine[] }) {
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
    <UsageCard
      label="Daily summary"
      name="Daily usage"
      left={combined}
      meta={reset ? <span>{reset}</span> : undefined}
    >
      {known.length > 0 && (
        <div className="divide-(--edge) mt-0.5 flex flex-col divide-y">
          {known.map((line) => {
            const countText = line.count
              ? usageCountText(
                  line.period,
                  typeof line.count === "string" ? line.count : undefined
                )
              : null
            return (
              <div
                key={line.key}
                className="flex min-w-0 items-baseline justify-between gap-x-3 py-2 text-xs first:pt-1 last:pb-0"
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
    </UsageCard>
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
        title: "Your API spend allowance was restored.",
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
  const dailyLines: DailyLine[] = [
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
  ]

  return (
    <div className={cn(SETTINGS_PAGE, "@container/usage")}>
      {promos.length > 0 && (
        <Group label="Promotional models" framed={false}>
          <div className="grid gap-2 @min-[32rem]/usage:grid-cols-2">
            {promos.map((promo) => {
              const model = findUsageModel(data.availableModels, promo)
              return (
                <Meter
                  key={promo.id}
                  label={promo.name}
                  name={`${promo.name} promotional allowance`}
                  period={promo}
                  count="requests"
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

      {dailyLines.length > 0 && (
        <Group
          label={signedIn ? "Daily usage" : "Guest daily usage"}
          index={promos.length > 0 ? 1 : 0}
          framed={false}
        >
          <DailyUsageCard lines={dailyLines} />
        </Group>
      )}

      {signedIn && data.streak && (
        <Group label="Daily streak" index={2}>
          <div className="flex items-center gap-3 px-4 py-3.5">
            <span className="bg-foreground/[0.04] text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
              <Flame aria-hidden className="size-4" strokeWidth={1.8} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium tabular-nums">
                {data.streak.current}{" "}
                {data.streak.current === 1 ? "day" : "days"}
              </p>
              <p className="text-muted-foreground mt-0.5 text-xs leading-5">
                Get a reply in Orlon Chat or Code to count today.
              </p>
            </div>
            {data.streak.best > 0 && (
              <span className="border-(--edge) text-muted-foreground shrink-0 rounded-full border px-2.5 py-1 text-[11px] tabular-nums">
                Best {data.streak.best} {data.streak.best === 1 ? "day" : "days"}
              </span>
            )}
          </div>
        </Group>
      )}

      {showBank && (
        <Group label="Banked resets" index={3}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="bg-foreground/[0.04] text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
                <RotateCcw aria-hidden className="size-4" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium tabular-nums">
                  {data.bankedResets.toLocaleString()} available
                </p>
                <p className="text-muted-foreground mt-0.5 text-xs leading-5">
                  Each reset restores your API spend allowance.
                </p>
              </div>
            </div>
            {canRedeem && !confirming && (
              <Button
                size="sm"
                variant="outline"
                className={SETTINGS_ACTION}
                onClick={() => setConfirming(true)}
              >
                Use a reset
              </Button>
            )}
          </div>
          {confirming && canRedeem && (
            <div className="bg-foreground/[0.025] flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
              <p className="text-sm">Use 1 reset now?</p>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  className={SETTINGS_ACTION}
                  onClick={() => setConfirming(false)}
                  disabled={redeeming}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className={SETTINGS_ACTION}
                  onClick={redeem}
                  disabled={redeeming}
                  aria-busy={redeeming}
                >
                  {redeeming && (
                    <Loader2
                      aria-hidden
                      className="size-4 animate-spin motion-reduce:animate-none"
                    />
                  )}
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
          "group hover:bg-accent focus-visible:ring-ring flex min-h-12 items-center justify-between gap-3 px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset"
        )}
      >
        Compare plans
        <span className="text-muted-icon border-(--edge) ease-standard grid size-7 place-items-center rounded-full border transition-transform duration-(--duration-hover) group-hover:translate-x-0.5">
          <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.8} />
        </span>
      </Link>
    </div>
  )
}
