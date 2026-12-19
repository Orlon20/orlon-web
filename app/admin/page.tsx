"use client"

import { useAdminPermissions } from "@/app/admin/admin-permissions"
import { AdminQueryError, AdminSkeleton } from "@/app/admin/admin-state"
import {
  AdminModelIcon,
  Chip,
  Delta,
  PageHead,
  Panel,
  RangePicker,
  SectionLocked,
  StatTile,
  UserAvatar,
} from "@/app/admin/admin-ui"
import { TrendChart } from "@/app/admin/charts"
import {
  useAdminAudit,
  useAdminDiagSummary,
  useAdminNewestUsers,
  useAdminStats,
} from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import {
  percentChange,
  providerName,
  requestsIn,
  splitRange,
  summarize,
  tokensPerRequest,
  type AdminRange,
} from "@/lib/admin/analytics"
import {
  displayName,
  formatAgo,
  formatDate,
  formatMoney,
  formatMs,
  formatNumber,
  formatPercent,
  PLAN_LABEL,
  planOf,
} from "@/lib/admin/format"
import type { AdminPlan } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleDollarSign,
  MessageSquare,
  RefreshCw,
  Server,
  ShieldCheck,
  UserPlus,
} from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"

function BudgetBar({
  spend,
  budget,
}: {
  spend: number | undefined
  budget: number | null
}) {
  if (!budget || budget <= 0) {
    return (
      <p className="text-muted-foreground mt-3 text-xs leading-4">
        Set a daily spend alert in the owner API to track a budget here.
      </p>
    )
  }
  const used = spend ?? 0
  const ratio = Math.min(1, used / budget)
  const over = used > budget
  return (
    <div className="border-border/50 mt-3 border-t pt-2.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Today&apos;s budget</span>
        <span
          className={cn(
            "font-medium tabular-nums",
            over ? "text-destructive" : "text-foreground"
          )}
        >
          {formatMoney(used)} / {formatMoney(budget)}
        </span>
      </div>
      <div className="bg-muted mt-1 h-1.5 overflow-hidden rounded-full">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-(--duration-layout)",
            over ? "bg-destructive" : "bg-foreground/70"
          )}
          style={{ width: `${Math.max(used > 0 ? 2 : 0, ratio * 100)}%` }}
        />
      </div>
    </div>
  )
}

export default function AdminOverviewPage() {
  const [range, setRange] = useState<AdminRange>(30)
  const { can, isOwner } = useAdminPermissions()
  const allowed = can("overview.view")
  const stats = useAdminStats(range * 2, allowed)
  const canAudit = allowed && can("audit.view")
  const canCrashes = allowed && isOwner
  const canAccounts = allowed && can("accounts.view")
  const audit = useAdminAudit(canAudit)
  const crashes = useAdminDiagSummary("24h", canCrashes)
  const newest = useAdminNewestUsers(canAccounts)

  const view = useMemo(() => {
    const data = stats.data
    if (!data) return null
    const days = data.days ?? []
    const { current, previous } = splitRange(days, range)
    const now = summarize(current)
    const before = summarize(previous)
    const compareLabel = `vs previous ${range} days`
    const failureRate = now.requests ? now.errors / now.requests : 0
    const previousFailureRate = before.requests
      ? before.errors / before.requests
      : 0
    const totalPlan = (["free", "plus", "pro"] as AdminPlan[]).reduce(
      (sum, plan) => sum + (data.plans?.[plan] ?? 0),
      0
    )
    const paid =
      (data.plans?.plus ?? 0) + (data.plans?.pro ?? 0)

    const previousOffset = current.length - previous.length
    const previousAt = (index: number) =>
      index >= previousOffset ? previous[index - previousOffset] : undefined

    const tokenChart = current.map((day, index) => {
      const earlier = previousAt(index)
      return {
        label: day.day.slice(5),
        current: (day.tin ?? 0) + (day.tout ?? 0),
        previous: earlier ? (earlier.tin ?? 0) + (earlier.tout ?? 0) : undefined,
      }
    })
    const chart = current.map((day, index) => {
      const earlier = previousAt(index)
      return {
        label: day.day.slice(5),
        current: requestsIn(day),
        previous: earlier ? requestsIn(earlier) : undefined,
      }
    })
    const signupChart = current.map((day, index) => {
      const earlier = previousAt(index)
      return {
        label: day.day.slice(5),
        current: day.signupsTotal ?? 0,
        previous: earlier ? (earlier.signupsTotal ?? 0) : undefined,
      }
    })
    return {
      data,
      now,
      before,
      compareLabel,
      failureRate,
      previousFailureRate,
      totalPlan,
      paid,
      chart,
      signupChart,
      tokenChart,
      tokenRate: tokensPerRequest(current),
      previousTokenRate: tokensPerRequest(previous),
      hasTokenData: current.some((day) => day.tin != null || day.tout != null),
      models: Object.entries(now.models)
        .sort(([, a], [, b]) => (b.n || 0) - (a.n || 0))
        .slice(0, 6)
        .map(([id, model]) => ({
          id,
          name: id
            .replace("cloudflare/@cf/", "")
            .replace(/^(?:gpurouter|martllm|tokenrouter):/, ""),
          provider: providerName(id),
          requests: model.n || 0,
          errors: model.err || 0,
          cost: model.cost || 0,
          averageMs: model.c ? (model.ms || 0) / model.c : 0,
        })),
      // A model is failing when at least 5% of a meaningful number of requests failed.
      failing: Object.entries(now.models)
        .map(([id, model]) => ({
          id,
          name: id
            .replace("cloudflare/@cf/", "")
            .replace(/^(?:gpurouter|martllm|tokenrouter):/, ""),
          requests: model.n || 0,
          errors: model.err || 0,
        }))
        .filter((model) => model.requests >= 20 && model.errors / model.requests >= 0.05)
        .sort((a, b) => b.errors / b.requests - a.errors / a.requests)
        .slice(0, 3),
      activity: [...(audit.data?.log ?? [])]
        .sort((a, b) => (b.t ?? 0) - (a.t ?? 0))
        .slice(0, 6),
    }
  }, [stats.data, audit.data, range])

  const refresh = () => {
    if (allowed) void stats.refetch()
    if (canAudit) void audit.refetch()
    if (canCrashes) void crashes.refetch()
    if (canAccounts) void newest.refetch()
  }

  if (!allowed) {
    return (
      <SectionLocked
        title="Overview"
        detail="Ask the owner to add Overview to your admin access. You can still use any section that is already assigned."
      >
        {can("analytics.view") && (
          <Button asChild size="sm" className="h-8 pointer-coarse:min-h-11 rounded-full px-3">
            <Link href="/admin/analytics">Open Analytics</Link>
          </Button>
        )}
      </SectionLocked>
    )
  }

  if (stats.isPending) {
    return (
      <div className="space-y-4">
        <PageHead title="Overview" description="Loading live owner data." />
        <AdminSkeleton rows={4} />
      </div>
    )
  }

  if (stats.isError || !view) {
    return (
      <div className="space-y-4">
        <PageHead title="Overview" />
        <AdminQueryError error={stats.error} onRetry={refresh} />
      </div>
    )
  }

  const {
    data,
    now,
    compareLabel,
    failureRate,
    previousFailureRate,
    totalPlan,
    paid,
    chart,
    signupChart,
    tokenChart,
    tokenRate,
    previousTokenRate,
    hasTokenData,
    models,
    failing,
    activity,
  } = view
  const budget = Number(data.alertBudget) || null
  const plans: AdminPlan[] = ["free", "plus", "pro"]
  const goAnalytics = (focus: string) =>
    `/admin/analytics?range=${range}&focus=${focus}`

  return (
    <div className="space-y-5">
      <PageHead
        title="Overview"
      >
        <RangePicker value={range} onChange={setRange} />
        <Button
          variant="outline"
          size="sm"
          className="size-9 rounded-full p-0"
          onClick={refresh}
          disabled={stats.isFetching || audit.isFetching}
          aria-label="Refresh dashboard"
        >
          <RefreshCw
            className={cn(
              "size-3.5",
              (stats.isFetching || audit.isFetching) && "animate-spin"
            )}
            strokeWidth={1.8}
          />
        </Button>
      </PageHead>

      <NeedsAttention
        items={[
          ...(isOwner && (data.reports ?? 0) > 0
            ? [
                {
                  tone: "warning" as const,
                  text: `${formatNumber(data.reports)} report${data.reports === 1 ? "" : "s"} waiting for review`,
                  href: "/admin/reports",
                  action: "Review",
                },
              ]
            : []),
          ...(isOwner && (crashes.data?.counts.openIssues ?? 0) > 0
            ? [
                {
                  tone: "warning" as const,
                  text: `${formatNumber(crashes.data?.counts.openIssues)} open app crash issue${crashes.data?.counts.openIssues === 1 ? "" : "s"} · ${formatNumber(crashes.data?.counts.today)} reports today`,
                  href: "/admin/diagnostics",
                  action: "Open",
                },
              ]
            : []),
          ...(budget && (data.spend?.day ?? 0) >= budget * 0.8
            ? [
                {
                  tone: (data.spend?.day ?? 0) > budget ? ("danger" as const) : ("warning" as const),
                  text: `Today's spend is ${formatMoney(data.spend?.day)} of the ${formatMoney(budget)} budget`,
                  href: goAnalytics("cost"),
                  action: "Costs",
                },
              ]
            : []),
          ...failing.map((model) => ({
            tone: "warning" as const,
            text: `${model.name} failed ${formatPercent(model.errors, model.requests)} of ${formatNumber(model.requests)} requests`,
            href: goAnalytics("reliability"),
            action: "Details",
          })),
          ...(data.system?.backups && !data.system.backups.done
            ? [{ tone: "warning" as const, text: "The last backup didn't finish" }]
            : []),
          // Report alerts are covered by the reports row above.
          ...(data.alerts ?? [])
            .filter((alert) => !(isOwner && /report/i.test(alert.text)))
            .map((alert) => ({
              tone: alert.level === "bad" ? ("danger" as const) : ("warning" as const),
              text: alert.text,
            })),
        ]}
      />

      <div className="grid grid-cols-2 gap-3 @xl:grid-cols-3 @6xl:grid-cols-6">
        <StatTile
          label="Active / day"
          value={formatNumber(Math.round(now.dauAverage))}
          hint={`${formatNumber(now.dauLast)} today · ${formatNumber(
            data.wau
          )} this week`}
          icon={Activity}
          href={goAnalytics("usage")}
          delta={percentChange(now.dauAverage, view.before.dauAverage)}
          compareLabel={compareLabel}
        />
        <StatTile
          label="New accounts"
          value={formatNumber(now.signups)}
          hint={`${formatNumber(data.users)} total · ${formatNumber(
            data.withEmail
          )} with email`}
          icon={UserPlus}
          href="/admin/users"
          delta={percentChange(now.signups, view.before.signups)}
          compareLabel={compareLabel}
        />
        <StatTile
          label="Requests"
          value={formatNumber(now.requests)}
          hint={`${formatNumber(data.totals?.req)} all time`}
          icon={MessageSquare}
          href={goAnalytics("usage")}
          delta={percentChange(now.requests, view.before.requests)}
          compareLabel={compareLabel}
        />
        <StatTile
          label="Spend"
          value={formatMoney(now.cost)}
          hint={`${formatMoney(data.spend?.day)} today · ${formatMoney(
            data.spend?.week
          )} this week`}
          icon={CircleDollarSign}
          href={goAnalytics("cost")}
          delta={percentChange(now.cost, view.before.cost)}
          inverse
          compareLabel={compareLabel}
        />
        <StatTile
          label="Failure rate"
          value={formatPercent(now.errors, now.requests)}
          hint={`${formatNumber(now.errors)} of ${formatNumber(
            now.requests
          )} requests`}
          icon={AlertTriangle}
          href={goAnalytics("reliability")}
          delta={percentChange(failureRate, previousFailureRate)}
          inverse
          compareLabel={compareLabel}
        />
        <StatTile
          label="Paid accounts"
          value={formatNumber(paid)}
          hint={`${formatNumber(totalPlan)} total · ${formatPercent(
            paid,
            totalPlan
          )} on a plan`}
          icon={ShieldCheck}
          href="/admin/users"
        />
      </div>

      <div className="grid gap-4 @3xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <Panel
          title="Requests"
          hint={`Last ${range} days compared with the previous ${range} days`}
          action={
            <Link
              href={goAnalytics("usage")}
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 text-xs font-medium"
            >
              Details
              <ArrowRight className="size-3" strokeWidth={1.8} />
            </Link>
          }
        >
          <TrendChart
            data={chart}
            label={`Requests per day for the last ${range} days`}
            format={formatNumber}
          />
          <div className="border-border/40 mt-3 grid grid-cols-3 gap-2 border-t pt-2.5">
            {[
              ["Today", chart.at(-1)?.current ?? 0],
              ["Average", Math.round(now.requests / Math.max(1, now.days))],
              ["Peak", Math.max(0, ...chart.map((point) => point.current))],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-muted-foreground text-xs">{label}</p>
                <p className="text-[13px] font-medium tabular-nums">
                  {formatNumber(value as number)}
                </p>
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title="Plan mix"
          hint="Current accounts by subscription"
          action={
            <Chip tone={paid ? "default" : "warning"}>
              {formatNumber(paid)} paid
            </Chip>
          }
        >
          <div className="space-y-2.5">
            {plans.map((plan) => {
              const count = data.plans?.[plan] ?? 0
              const share = totalPlan ? (count / totalPlan) * 100 : 0
              return (
                <div key={plan}>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium">{PLAN_LABEL[plan]}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatNumber(count)}
                      {totalPlan ? ` · ${Math.round(share)}%` : ""}
                    </span>
                  </div>
                  <div className="bg-muted mt-1 h-1.5 overflow-hidden rounded-full">
                    <div
                      className="bg-foreground/70 h-full rounded-full"
                      style={{
                        width: `${count ? Math.max(1.5, share) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
          <BudgetBar spend={data.spend?.day} budget={budget} />
        </Panel>
      </div>

      <Panel
        title="Token usage"
        hint={`Reported usage over the last ${range} days`}
        action={
          can("analytics.view") && (
            <Button asChild size="sm" variant="ghost" className="h-8 pointer-coarse:min-h-11 gap-1.5">
              <Link href={goAnalytics("tokens")}>
                Token analytics
                <ArrowRight className="size-3.5" strokeWidth={1.8} />
              </Link>
            </Button>
          )
        }
      >
        {hasTokenData ? (
          <>
            <dl className="border-border/50 mb-4 grid grid-cols-2 gap-x-4 gap-y-3 border-b pb-4 tabular-nums @sm:grid-cols-4">
              {[
                { label: "Total", value: now.tokensIn + now.tokensOut },
                { label: "Input", value: now.tokensIn },
                { label: "Output", value: now.tokensOut },
                { label: "Per request", value: tokenRate === null ? null : Math.round(tokenRate) },
              ].map(({ label, value }) => (
                <div key={label} className="min-w-0">
                  <dt className="text-muted-foreground text-xs">{label}</dt>
                  <dd className="mt-1 flex flex-wrap items-baseline gap-x-2 text-base font-medium [overflow-wrap:anywhere] sm:text-lg">
                    {formatNumber(value)}
                    {label === "Per request" && tokenRate !== null && previousTokenRate !== null && (
                      <Delta value={percentChange(tokenRate, previousTokenRate)} label={compareLabel} />
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <TrendChart
              data={tokenChart}
              label={`Reported input and output tokens per day for the last ${range} days`}
              format={formatNumber}
            />
          </>
        ) : (
          <p className="text-muted-foreground py-4 text-sm">The owner API has no token figures for this period.</p>
        )}
        {typeof data.totals?.tin === "number" && typeof data.totals?.tout === "number" && (
          <p className="text-muted-foreground mt-3 border-t border-border/50 pt-3 text-xs tabular-nums">
            Lifetime total <span className="text-foreground ml-1 font-medium">{formatNumber(data.totals.tin + data.totals.tout)}</span>
          </p>
        )}
      </Panel>

      <div className="grid gap-4 @3xl:grid-cols-2">
        <Panel
          title="New accounts"
          hint={`Sign-ups in the last ${range} days`}
          action={
            <Link
              href="/admin/users"
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 text-xs font-medium"
            >
              People
              <ArrowRight className="size-3" strokeWidth={1.8} />
            </Link>
          }
        >
          <TrendChart
            data={signupChart}
            label={`New accounts per day for the last ${range} days`}
            format={formatNumber}
          />
          {(newest.data?.length ?? 0) > 0 && (
            <ul className="border-border/40 mt-3 divide-y divide-border/40 border-t">
              {newest.data?.map((user) => (
                <li key={user.username}>
                  <Link
                    href={`/admin/users/${encodeURIComponent(user.username)}`}
                    className="hover:bg-accent/50 focus-visible:ring-ring -mx-2 flex items-center gap-2.5 rounded-md px-2 py-2 text-xs outline-none focus-visible:ring-[3px]"
                  >
                    <UserAvatar user={user} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium" title={displayName(user)}>{displayName(user)}</span>
                      <span className="text-muted-foreground block truncate" title={`@${user.username}`}>@{user.username}</span>
                    </span>
                    <span className="text-muted-foreground shrink-0">{PLAN_LABEL[planOf(user)]}</span>
                    <span className="text-muted-foreground shrink-0 text-right tabular-nums">
                      {formatDate(user.created)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Model health"
          hint={`Requests and reply speed over the last ${range} days`}
          flush
        >
          {models.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-xs">
                <thead className="bg-background/35 text-muted-foreground">
                  <tr className="border-border/50 border-b">
                    <th scope="col" className="px-4 py-2 font-medium">Model</th>
                    <th scope="col" className="py-2 pr-2.5 text-right font-medium">
                      Requests
                    </th>
                    <th scope="col" className="py-2 pr-2.5 text-right font-medium">
                      Failed
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">
                      Reply
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {models.map((model) => (
                    <tr
                      key={model.id}
                      className="border-border/40 hover:bg-accent/35 border-b transition-colors last:border-0"
                    >
                      <td className="max-w-[14rem] px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <AdminModelIcon model={model} className="size-4" />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{model.name}</p>
                            <p className="text-muted-foreground text-[11px]">
                              {model.provider}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 pr-2.5 text-right tabular-nums">
                        {formatNumber(model.requests)}
                      </td>
                      <td
                        className={cn(
                          "py-2.5 pr-2.5 text-right tabular-nums",
                          model.errors > 0 && "text-warning"
                        )}
                      >
                        {model.errors
                          ? formatPercent(model.errors, model.requests)
                          : "0"}
                      </td>
                      <td className="text-muted-foreground py-2.5 pr-4 text-right tabular-nums">
                        {formatMs(model.averageMs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground px-3.5 py-6 text-center text-xs">
              No model traffic in this period.
            </p>
          )}
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel
          title="Recent activity"
          hint="The latest changes made from this console"
          flush
        >
          {activity.length ? (
            <div className="divide-border/40 divide-y">
              {activity.map((entry, index) => (
                <div
                  key={`${entry.t}-${index}`}
                  className="flex items-start justify-between gap-4 px-3.5 py-2"
                >
                  <p className="min-w-0 flex-1 text-xs leading-4">{entry.what}</p>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {entry.t ? formatAgo(entry.t) : ""}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground px-3.5 py-5 text-center text-xs">
              Nothing has been changed from this console yet.
            </p>
          )}
        </Panel>

        <Panel title="Service" hint="Read-only deployment health">
          <div className="divide-border/40 divide-y">
            {data.system?.refuselessConfigured !== undefined && (
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-1.5 text-xs first:pt-0">
                <div>
                  <p className="text-muted-foreground">Refuseless</p>
                  <p className="text-muted-foreground">DeepSeek and MiniMax text replies</p>
                </div>
                <div className="text-right tabular-nums">
                  <p>{data.system.refuselessConfigured ? "Configured" : "Not configured"}</p>
                  {data.system.refuselessConfigured && (
                    <p className="text-muted-foreground">
                      {formatNumber((data.days ?? []).slice(-range).reduce((total, day) => total + (day.refuseless?.replies ?? 0), 0))} replies ·{" "}
                      {formatMoney((data.days ?? []).slice(-range).reduce((total, day) => total + (day.refuseless?.cost ?? 0), 0))}
                    </p>
                  )}
                </div>
              </div>
            )}
            {now.latency.chat?.average ? (
              <div className="flex items-center justify-between gap-3 py-1.5 text-xs first:pt-0 last:pb-0">
                <span className="text-muted-foreground">Chat reply speed</span>
                <span className="tabular-nums">
                  {formatMs(now.latency.chat.average)} avg ·{" "}
                  {formatMs(now.latency.chat.p95)} p95
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3 py-1.5 text-xs">
              <span className="text-muted-foreground">Suspended accounts</span>
              <span className="tabular-nums">
                {formatNumber(data.suspended)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 py-1.5 text-xs last:pb-0">
              <span className="text-muted-foreground">Backups</span>
              <Chip
                tone={
                  data.system?.backups?.done
                    ? "default"
                    : data.system?.backups
                      ? "warning"
                      : "default"
                }
              >
                {data.system?.backups?.done
                  ? "Current"
                  : data.system?.backups
                    ? "Check"
                    : "Not reported"}
              </Chip>
            </div>
          </div>
          <div className="border-border/40 mt-2 flex items-center gap-1.5 border-t pt-2 text-xs">
            <Server
              className="text-muted-foreground size-3"
              strokeWidth={1.8}
            />
            <span className="text-muted-foreground">
              {data.system?.backups?.day
                ? `Last backup ${data.system.backups.day} · ${formatNumber(
                    data.system.backups.accounts
                  )} accounts`
                : "Backup state is not reported by this API."}
            </span>
          </div>
        </Panel>
      </div>

      <p className="text-muted-foreground text-xs tabular-nums">
        Live from the owner API · last day {data.days?.at(-1)?.day ?? "not reported"}
      </p>
    </div>
  )
}

type AttentionItem = {
  tone: "warning" | "danger"
  text: string
  href?: string
  action?: string
}

/** What the owner should look at today, each with the page that fixes it. Quiet when there is nothing. */
function NeedsAttention({ items }: { items: AttentionItem[] }) {
  if (!items.length) {
    return (
      <p className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
        <CheckCircle2 className="text-success size-3.5" strokeWidth={1.8} />
        Nothing needs attention
      </p>
    )
  }
  return (
    <Panel title="Needs attention" flush>
      <ul className="divide-border/40 divide-y">
        {items.map((item, index) => (
          <li key={index} className="flex items-center gap-2.5 px-4 py-2.5 text-xs">
            <span
              aria-hidden
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                item.tone === "danger" ? "bg-destructive" : "bg-warning"
              )}
            />
            <span className="min-w-0 flex-1 leading-4">{item.text}</span>
            {item.href && (
              <Link
                href={item.href}
                className="text-muted-foreground hover:text-foreground inline-flex shrink-0 items-center gap-0.5 font-medium"
              >
                {item.action ?? "Open"}
                <ArrowRight className="size-3" strokeWidth={1.8} />
              </Link>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}
