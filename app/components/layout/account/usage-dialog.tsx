"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  PLAN_LABELS,
  useOrlonAccount,
  useOrlonUsage,
  type UsagePeriod,
} from "@/lib/orlon/account-provider"
import { findUsageModel, UsageMakerIcon, UsageMakerIcons } from "@/components/common/usage-maker-icons"
import { cn } from "@/lib/utils"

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

export function UsageRow({
  label,
  period,
  trailing,
}: {
  label: string
  period: UsagePeriod
  trailing?: React.ReactNode
}) {
  const left = leftPercent(period)
  const reset = left !== null ? resetText(period.resetsAt) : null
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate">{label}</span>
          {trailing}
        </span>
        <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
          {left === null ? "Unavailable" : `${left}% left`}
        </span>
      </div>
      {left !== null && (
        <div
          className="bg-muted h-1 overflow-hidden rounded-full"
          role="progressbar"
          aria-label={`${label} left`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={left}
          aria-valuetext={`${left}% left`}
        >
          <div
            className={cn(
              "ease-standard h-full rounded-full transition-transform duration-300 motion-reduce:transition-none",
              left <= 10
                ? "bg-destructive"
                : left <= 30
                  ? "bg-warning"
                  : "bg-accent-brand/75"
            )}
            style={{
              transform: `scaleX(${left / 100})`,
              transformOrigin: "left",
            }}
          />
        </div>
      )}
      {left !== null && reset && (
        <span className="text-muted-foreground text-xs">{reset}</span>
      )}
    </div>
  )
}

export function UsageDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { account } = useOrlonAccount()
  const { data, isLoading, isError } = useOrlonUsage(open)
  const plan =
    account.state === "signedIn" && account.user.plan
      ? PLAN_LABELS[account.user.plan]
      : null
  const promos = (data?.promoModels ?? []).filter((promo) => promo.known)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-6 sm:max-w-[380px]">
        <DialogHeader className="mb-5 text-left">
          <DialogTitle className="text-lg font-medium tracking-tight">
            Usage
          </DialogTitle>
          <DialogDescription>
            {plan ? `Your ${plan} plan allowance.` : "Your current allowance."}
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          // Same footprint as the loaded rows, so nothing jumps.
          <div className="flex flex-col gap-5" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex flex-col gap-2">
                <div className="bg-muted h-4 w-1/3 rounded" />
                <div className="bg-muted h-1 rounded-full" />
              </div>
            ))}
          </div>
        ) : !data || isError ? (
          <p className="text-muted-foreground text-sm">
            Usage isn&apos;t available right now. Try again in a moment.
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            {promos.length > 0 && (
              <div className="flex flex-col gap-4">
                {promos.map((promo) => {
                  const model = findUsageModel(data.availableModels, promo)
                  return (
                    <UsageRow
                      key={promo.id}
                      label={promo.name}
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
            )}
            {promos.length > 0 && <div className="bg-border/70 h-px" />}
            <UsageRow
              label="Shared daily allowance"
              period={data.day}
              trailing={<UsageMakerIcons models={data.availableModels} />}
            />
            {account.state === "signedIn" && data.signedIn && (
              <div className="border-border flex items-baseline justify-between gap-3 border-t pt-4 text-sm">
                <span>Banked resets</span>
                <span className="text-muted-foreground tabular-nums">
                  {data.bankedResets.toLocaleString()} available
                </span>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
