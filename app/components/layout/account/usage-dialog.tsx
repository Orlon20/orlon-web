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

function resetText(resetsAt: number | null) {
  if (!resetsAt) return null
  const ms = resetsAt * (resetsAt < 1e12 ? 1000 : 1) - Date.now()
  if (ms <= 0) return "Resets soon"
  const hours = Math.round(ms / 3_600_000)
  if (hours < 1) return `Resets in ${Math.max(1, Math.round(ms / 60_000))} min`
  if (hours < 48) return `Resets in ${hours} h`
  return `Resets in ${Math.round(hours / 24)} days`
}

export function UsageRow({
  label,
  period,
}: {
  label: string
  period: UsagePeriod
}) {
  const percent =
    period.known && period.percent !== null ? Math.round(period.percent) : null
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {percent === null ? "Unavailable" : `${percent}% used`}
        </span>
      </div>
      <div
        className="bg-muted h-1.5 overflow-hidden rounded-full"
        role="progressbar"
        aria-label={`${label} usage`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
      >
        <div
          className="bg-foreground/70 ease-standard h-full rounded-full transition-[width] duration-(--duration-dropdown)"
          style={{ width: `${percent ?? 0}%` }}
        />
      </div>
      {percent !== null && resetText(period.resetsAt) && (
        <span className="text-muted-foreground text-xs">
          {resetText(period.resetsAt)}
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
            <UsageRow label="Today" period={data.day} />
            <UsageRow label="This week" period={data.week} />
            <UsageRow label="This month" period={data.month} />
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
