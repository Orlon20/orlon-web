import type { UsagePeriod } from "@/lib/orlon/account-provider"
import { cn } from "@/lib/utils"

export function resetText(resetsAt: number | null) {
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
export function leftPercent(period: UsagePeriod) {
  if (!period.known || period.percent === null) return null
  const used = Math.min(100, Math.max(0, Math.round(period.percent)))
  return 100 - used
}

/** "12 of 20 requests used", or the plain count when no unit is given. */
export function usageCountText(period: UsagePeriod, unit?: string) {
  if (period.spent === null || period.limit === null || period.limit <= 0)
    return null
  const counts = `${period.spent.toLocaleString()} of ${period.limit.toLocaleString()}`
  return unit ? `${counts} ${unit} used` : `${counts} used`
}

export function UsageMeterBar({
  name,
  percent,
  className,
}: {
  name: string
  percent: number
  className?: string
}) {
  return (
    <div
      className={cn("bg-muted h-1.5 overflow-hidden rounded-full", className)}
      role="progressbar"
      aria-label={`${name} left`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${percent}% left`}
    >
      <div
        className={cn(
          "ease-standard h-full rounded-full transition-transform duration-300 motion-reduce:transition-none",
          percent <= 10
            ? "bg-destructive"
            : percent <= 30
              ? "bg-warning"
              : "bg-accent-brand/75"
        )}
        style={{ transform: `scaleX(${percent / 100})`, transformOrigin: "left" }}
      />
    </div>
  )
}
