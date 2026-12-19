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
import {
  leftPercent,
  resetText,
  usageCountText,
  UsageMeterBar,
} from "./usage-meter"

export function UsageRow({
  label,
  period,
  trailing,
  countUnit,
}: {
  label: string
  period: UsagePeriod
  trailing?: React.ReactNode
  countUnit?: string
}) {
  const left = leftPercent(period)
  const reset = left !== null ? resetText(period.resetsAt) : null
  const count = left !== null ? usageCountText(period, countUnit) : null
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
      {left !== null && <UsageMeterBar name={label} percent={left} />}
      {(reset || count) && (
        <span className="text-muted-foreground flex flex-wrap gap-x-2 text-xs">
          {reset && <span>{reset}</span>}
          {count && <span>{count}</span>}
        </span>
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
          <div className="flex items-center gap-2">
            <DialogTitle className="text-lg font-medium tracking-tight">
              Usage
            </DialogTitle>
            {plan && (
              <span className="border-(--edge) text-muted-foreground rounded-full border px-2 py-0.5 text-[11px] leading-4 font-medium">
                {plan}
              </span>
            )}
          </div>
          <DialogDescription>
            {plan ? `Your ${plan} plan allowance.` : "Your current allowance."}
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          // Same footprint as the loaded rows, so nothing jumps.
          <div className="flex flex-col gap-5" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton-in flex flex-col gap-2">
                <div className="bg-muted h-4 w-1/3 rounded" />
                <div className="bg-muted h-1.5 rounded-full" />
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
                      countUnit="requests"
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
