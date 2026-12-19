"use client"

import { useAdminPermissions } from "@/app/admin/admin-permissions"
import { AdminQueryError, AdminSkeleton } from "@/app/admin/admin-state"
import {
  AdminSelect,
  BarList,
  Chip,
  KeyValue,
  PageHead,
  Panel,
  RangePicker,
  SectionLocked,
  StatTile,
} from "@/app/admin/admin-ui"
import { TrendChart } from "@/app/admin/charts"
import { useAdminConfig, useAdminStats } from "@/app/admin/use-admin"
import { Input } from "@/components/ui/input"
import {
  channelLabel,
  compactNumber,
  errorCauseRows,
  errorGroupLabel,
  groupErrors,
  modelRows,
  percentChange,
  providerName,
  providerRows,
  requestsIn,
  splitRange,
  summarize,
  totalCost,
  type AdminRange,
  type ErrorGroup,
} from "@/lib/admin/analytics"
import {
  formatMoney,
  formatMs,
  formatNumber,
  formatPercent,
} from "@/lib/admin/format"
import { cn } from "@/lib/utils"
import {
  AlertTriangle,
  ArrowRight,
  CircleDollarSign,
  Clock3,
  Cpu,
  Gauge,
  MessageSquare,
  Search,
  UserPlus,
} from "lucide-react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense, useEffect, useMemo, useState } from "react"

const SECTIONS = [
  ["usage", "Usage"],
  ["cost", "Spend"],
  ["reliability", "Reliability"],
  ["providers", "Providers"],
  ["models", "Models"],
] as const

function rangeFrom(value: string | null): AdminRange {
  return value === "7" || value === "14" || value === "30"
    ? (Number(value) as AdminRange)
    : 30
}

function Skeleton() {
  return (
    <div className="space-y-4">
      <PageHead title="Analytics" description="Loading live owner data." />
      <AdminSkeleton rows={5} />
    </div>
  )
}

function HealthChip({
  requests,
  errors,
}: {
  requests: number
  errors: number
}) {
  if (!requests) return <Chip>No traffic</Chip>
  const rate = (requests - errors) / requests
  if (rate >= 0.98) return <Chip tone="success">Healthy</Chip>
  if (rate >= 0.9) return <Chip tone="warning">Watch</Chip>
  return <Chip tone="danger">Issue</Chip>
}

function AnalyticsContent() {
  const searchParams = useSearchParams()
  const focus = searchParams.get("focus")
  const { can } = useAdminPermissions()
  const allowed = can("analytics.view")
  const [range, setRange] = useState<AdminRange>(() =>
    rangeFrom(searchParams.get("range"))
  )
  const [modelQuery, setModelQuery] = useState("")
  const [modelSort, setModelSort] = useState<
    "requests" | "errors" | "cost" | "latency"
  >("requests")

  const stats = useAdminStats(range * 2, allowed)
  const config = useAdminConfig(allowed)

  useEffect(() => {
    if (!focus || !stats.data) return
    const element = document.getElementById(`analytics-${focus}`)
    if (element) element.scrollIntoView({ block: "start" })
  }, [focus, stats.data])

  const providerById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const model of config.data?.models ?? []) {
      map[model.id] = model.provider || providerName(model.id)
    }
    return map
  }, [config.data])
  const nameById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const model of config.data?.models ?? []) {
      map[model.id] = model.name
    }
    return map
  }, [config.data])

  const view = useMemo(() => {
    const data = stats.data
    if (!data) return null
    const days = data.days ?? []
    const { current, previous } = splitRange(days, range)
    const now = summarize(current)
    const before = summarize(previous)
    const models = modelRows(
      now.models,
      (id) => providerById[id] || providerName(id)
    )
    const providers = providerRows(models)
    const errorGroups = groupErrors(now.errorCauses)
    const causes = errorCauseRows(now.errorCauses).slice(0, 10)
    const success = now.requests
      ? (now.requests - now.errors) / now.requests
      : null
    const previousSuccess = before.requests
      ? (before.requests - before.errors) / before.requests
      : null
    const previousOffset = current.length - previous.length
    const trend = (value: (day: (typeof current)[number]) => number) =>
      current.map((day, index) => {
        const earlier =
          index >= previousOffset ? previous[index - previousOffset] : undefined
        return {
          label: day.day.slice(5),
          current: value(day),
          previous: earlier ? value(earlier) : undefined,
        }
      })

    return {
      data,
      now,
      before,
      models,
      providers,
      errorGroups,
      causes,
      success,
      previousSuccess,
      requestsTrend: trend(requestsIn),
      spendTrend: trend(totalCost),
      errorsTrend: trend((day) => day.errs ?? 0),
      tokenTrend: trend((day) => (day.tin ?? 0) + (day.tout ?? 0)),
      costPerThousand: now.requests ? (now.cost / now.requests) * 1000 : 0,
      previousCostPerThousand: before.requests
        ? (before.cost / before.requests) * 1000
        : 0,
    }
  }, [stats.data, range, providerById])

  if (!allowed) {
    return (
      <SectionLocked
        title="Analytics"
        detail="Ask the owner to add Analytics to your admin access. Account and model sections stay available separately."
      />
    )
  }

  if (stats.isPending) return <Skeleton />
  if (stats.isError || !view) {
    return (
      <div className="space-y-4">
        <PageHead title="Analytics" />
        <AdminQueryError error={stats.error} onRetry={() => stats.refetch()} />
      </div>
    )
  }

  const {
    data,
    now,
    before,
    models,
    providers,
    errorGroups,
    causes,
    success,
    previousSuccess,
    requestsTrend,
    spendTrend,
    errorsTrend,
    tokenTrend,
    costPerThousand,
    previousCostPerThousand,
  } = view

  const filteredModels = models
    .filter((model) => {
      const query = modelQuery.trim().toLowerCase()
      if (!query) return true
      return `${nameById[model.id] ?? ""} ${model.id} ${model.provider}`
        .toLowerCase()
        .includes(query)
    })
    .sort((a, b) => {
      if (modelSort === "cost") return b.cost - a.cost
      if (modelSort === "errors") return b.errors - a.errors
      if (modelSort === "latency") return b.averageMs - a.averageMs
      return b.requests - a.requests
    })

  const planRows = Object.entries(now.byPlan)
    .map(([plan, count]) => ({
      label: plan ? plan[0].toUpperCase() + plan.slice(1) : "Unknown",
      value: count,
    }))
    .sort((a, b) => b.value - a.value)
  const clientRows = Object.entries(now.clients)
    .map(([client, count]) => ({
      label:
        client === "web"
          ? "Website"
          : client === "app"
            ? "Android app"
            : client,
      value: count,
    }))
    .sort((a, b) => b.value - a.value)
  const channelRows = Object.entries(now.requestsByChannel)
    .map(([channel, count]) => ({
      label: channelLabel(channel),
      value: count,
    }))
    .sort((a, b) => b.value - a.value)
  const costRows = Object.entries(now.costByChannel)
    .map(([channel, cost]) => ({
      label: channelLabel(channel),
      value: cost,
    }))
    .sort((a, b) => b.value - a.value)
  const groupRows = (
    [
      "provider",
      "busy",
      "limit",
      "allowance",
      "cancelled",
      "rejected",
      "other",
    ] as ErrorGroup[]
  ).map((group) => ({
    label: errorGroupLabel(group),
    value: errorGroups[group],
  }))
  const auto = now.auto
  const explicit = now.explicit
  const modelPicks = auto + explicit
  const compareLabel = `vs previous ${range} days`

  return (
    <div className="space-y-4">
      <PageHead
        title="Analytics"
        description="Requests, tokens, spend and reliability from the live owner API."
      >
        <RangePicker
          value={range}
          onChange={(next) => {
            setRange(next)
            const url = new URL(window.location.href)
            url.searchParams.set("range", String(next))
            window.history.replaceState(null, "", url)
          }}
        />
        <button
          type="button"
          onClick={() => stats.refetch()}
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex h-8 items-center rounded-full px-2 text-xs font-medium outline-none focus-visible:ring-[3px] max-md:min-h-11 pointer-coarse:min-h-11"
        >
          Refresh
        </button>
      </PageHead>

      <nav
        aria-label="Analytics sections"
        className="border-border/60 -mx-1 flex items-center gap-0.5 overflow-x-auto border-b px-1 pb-1.5"
      >
        {SECTIONS.map(([id, label]) => (
          <a
            key={id}
            href={`#analytics-${id}`}
            className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring inline-flex h-7 pointer-coarse:min-h-11 shrink-0 items-center rounded-full px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px]"
          >
            {label}
          </a>
        ))}
        <span className="text-muted-foreground ml-auto hidden pl-3 text-xs sm:inline">
          {now.days} days · {formatNumber(now.requests)} requests
        </span>
      </nav>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        <StatTile
          label="Requests"
          value={formatNumber(now.requests)}
          hint={`${formatNumber(before.requests)} previous period`}
          icon={MessageSquare}
          delta={percentChange(now.requests, before.requests)}
          compareLabel={compareLabel}
        />
        <StatTile
          label="Success rate"
          value={
            success === null
              ? "—"
              : formatPercent(now.requests - now.errors, now.requests)
          }
          hint={`${formatNumber(now.errors)} failed requests`}
          icon={Gauge}
          delta={
            success !== null && previousSuccess !== null
              ? percentChange(success, previousSuccess)
              : null
          }
          compareLabel={compareLabel}
        />
        <StatTile
          label="Spend"
          value={formatMoney(now.cost)}
          hint={`${formatMoney(costPerThousand)} per 1k requests`}
          icon={CircleDollarSign}
          delta={percentChange(now.cost, before.cost)}
          inverse
          compareLabel={compareLabel}
        />
        <StatTile
          label="Tokens"
          value={compactNumber(now.tokensIn + now.tokensOut)}
          hint={`${formatNumber(now.tokensIn)} in · ${formatNumber(
            now.tokensOut
          )} out`}
          icon={Cpu}
          delta={percentChange(
            now.tokensIn + now.tokensOut,
            before.tokensIn + before.tokensOut
          )}
          compareLabel={compareLabel}
        />
        <StatTile
          label="Avg reply"
          value={formatMs(now.latency.chat?.average)}
          hint={`${formatMs(now.latency.chat?.p95)} p95 · ${formatNumber(
            now.latency.chat?.n
          )} replies`}
          icon={Clock3}
          delta={percentChange(
            now.latency.chat?.average ?? 0,
            before.latency.chat?.average ?? 0
          )}
          inverse
          compareLabel={compareLabel}
        />
        <StatTile
          label="New accounts"
          value={formatNumber(now.signups)}
          hint={`${formatNumber(before.signups)} previous period`}
          icon={UserPlus}
          delta={percentChange(now.signups, before.signups)}
          compareLabel={compareLabel}
        />
      </div>

      <section id="analytics-usage" className="scroll-mt-20 space-y-3">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Panel
            title="Requests"
            hint={`${formatNumber(now.requests)} this period · previous ${range} days dashed`}
          >
            <TrendChart
              data={requestsTrend}
              label={`Requests per day for the last ${range} days`}
              format={formatNumber}
            />
          </Panel>
          <Panel title="Where requests come from" hint="This period">
            <BarList items={channelRows} format={formatNumber} />
          </Panel>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <Panel title="By plan" hint="Requests, not accounts">
            <BarList items={planRows} format={formatNumber} />
          </Panel>
          <Panel title="By client" hint="Requests from each client">
            <BarList items={clientRows} format={formatNumber} />
          </Panel>
          <Panel title="Model picking" hint="Automatic or chosen by hand">
            <BarList
              items={[
                { label: "Automatic", value: auto },
                { label: "Chosen", value: explicit },
              ]}
              format={formatNumber}
            />
            <div className="border-border/40 mt-2.5 border-t pt-2 text-xs">
              <KeyValue
                label="Auto share"
                value={modelPicks ? formatPercent(auto, modelPicks) : "—"}
              />
              <KeyValue
                label="Ratings"
                value={`${formatNumber(now.ratingsUp)} up · ${formatNumber(
                  now.ratingsDown
                )} down`}
              />
              <KeyValue
                label="Devices today"
                value={formatNumber(now.devices)}
              />
            </div>
          </Panel>
        </div>
      </section>

      <section id="analytics-cost" className="scroll-mt-20 space-y-3">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Panel
            title="Recorded spend"
            hint={`${formatMoney(now.cost)} this period · ${formatMoney(
              costPerThousand
            )} per 1k requests`}
          >
            <TrendChart
              data={spendTrend}
              label={`Recorded spend per day for the last ${range} days`}
              format={formatMoney}
            />
          </Panel>
          <Panel title="Spend by product" hint="This period">
            <BarList items={costRows} format={formatMoney} />
            <div className="border-border/40 mt-2.5 border-t pt-2">
              <KeyValue
                label="Cost per 1k requests"
                value={formatMoney(costPerThousand)}
              />
              <KeyValue
                label="Previous period"
                value={formatMoney(previousCostPerThousand)}
              />
              <KeyValue
                label="All-time recorded"
                value={formatMoney(data.totals?.cost)}
              />
            </div>
          </Panel>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <div id="analytics-tokens" className="min-w-0 scroll-mt-20">
            <Panel title="Tokens" hint="Input and output over the period">
              <TrendChart
                data={tokenTrend}
                label={`Tokens per day for the last ${range} days`}
                format={formatNumber}
              />
              <div className="border-border/40 mt-2.5 grid grid-cols-3 gap-2 border-t pt-2.5">
                <KeyValue label="Input" value={formatNumber(now.tokensIn)} />
                <KeyValue label="Output" value={formatNumber(now.tokensOut)} />
                <KeyValue
                  label="In / out"
                  value={
                    now.tokensOut
                      ? `${(now.tokensIn / now.tokensOut).toFixed(2)}×`
                      : "—"
                  }
                />
              </div>
            </Panel>
          </div>

          <Panel title="Top spenders" hint="All time, from the owner API" flush>
            {data.top?.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr className="border-border/50 border-b">
                      <th scope="col" className="px-3.5 py-1.5 font-medium">Person</th>
                      <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                        Requests
                      </th>
                      <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                        Chats
                      </th>
                      <th scope="col" className="py-1.5 pr-3.5 text-right font-medium">
                        Spend
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.top.slice(0, 8).map((person) => (
                      <tr
                        key={person.username}
                        className="border-border/40 border-b last:border-0"
                      >
                        <td className="px-3.5 py-1.5">
                          <Link
                            href={`/admin/users/${encodeURIComponent(person.username)}`}
                            className="hover:text-foreground text-muted-foreground inline-flex items-center gap-1 font-medium"
                          >
                            @{person.username}
                            <ArrowRight
                              className="size-2.5"
                              strokeWidth={1.8}
                            />
                          </Link>
                        </td>
                        <td className="py-1.5 pr-2 text-right tabular-nums">
                          {formatNumber(person.requests)}
                        </td>
                        <td className="py-1.5 pr-2 text-right tabular-nums">
                          {formatNumber(person.chats)}
                        </td>
                        <td className="py-1.5 pr-3.5 text-right tabular-nums">
                          {formatMoney(person.cost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-muted-foreground px-3.5 py-5 text-center text-xs">
                No recorded spend yet.
              </p>
            )}
          </Panel>
        </div>
      </section>

      <section id="analytics-reliability" className="scroll-mt-20 space-y-3">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <Panel
            title="Reliability"
            hint="Provider failures are kept apart from limits and cancellations"
          >
            <BarList items={groupRows} format={formatNumber} tone="danger" />
            <div className="border-border/40 mt-2.5 grid grid-cols-3 gap-2 border-t pt-2.5">
              <KeyValue
                label="Rate limited"
                value={formatNumber(now.limited)}
              />
              <KeyValue label="Hit a cap" value={formatNumber(now.capped)} />
              <KeyValue
                label="Signed out"
                value={formatNumber(now.signedOut)}
              />
            </div>
          </Panel>

          <Panel
            title="Errors by cause"
            hint="Codes recorded by the owner API"
            flush
          >
            {causes.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr className="border-border/50 border-b">
                      <th scope="col" className="px-3.5 py-1.5 font-medium">Cause</th>
                      <th scope="col" className="py-1.5 pr-3.5 text-right font-medium">
                        Count
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {causes.map((cause) => (
                      <tr
                        key={cause.code}
                        className="border-border/40 border-b last:border-0"
                      >
                        <td className="px-3.5 py-1.5">
                          <span className="font-medium">{cause.label}</span>
                          <span className="text-muted-foreground ml-1.5 text-xs">
                            {errorGroupLabel(cause.group)}
                          </span>
                        </td>
                        <td className="py-1.5 pr-3.5 text-right tabular-nums">
                          {formatNumber(cause.count)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-muted-foreground px-3.5 py-5 text-center text-xs">
                No failed requests in this period.
              </p>
            )}
            <div className="border-border/50 border-t px-3.5 py-2 text-xs">
              <span className="text-muted-foreground">
                {formatNumber(now.errors)} failures ·{" "}
                {formatPercent(now.errors, now.requests)} of requests
              </span>
            </div>
          </Panel>
        </div>

        <Panel title="Failures per day" hint="Every recorded error code">
          <TrendChart
            data={errorsTrend}
            label={`Failed requests per day for the last ${range} days`}
            format={formatNumber}
          />
        </Panel>
      </section>

      <section id="analytics-providers" className="scroll-mt-20">
        <Panel
          title="Provider health"
          hint="Derived from model traffic; success is answered requests over attempted requests"
          flush
        >
          {providers.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr className="border-border/50 border-b">
                    <th scope="col" className="px-3.5 py-1.5 font-medium">Provider</th>
                    <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                      Models
                    </th>
                    <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                      Requests
                    </th>
                    <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                      Success
                    </th>
                    <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                      Avg reply
                    </th>
                    <th scope="col" className="py-1.5 pr-3.5 text-right font-medium">
                      Spend
                    </th>
                    <th scope="col" className="py-1.5 pr-3.5 text-right font-medium">
                      Health
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {providers.map((provider) => (
                    <tr
                      key={provider.provider}
                      className="border-border/40 border-b last:border-0"
                    >
                      <td className="px-3.5 py-1.5 font-medium">
                        {provider.provider}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {provider.models}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {formatNumber(provider.requests)}
                      </td>
                      <td
                        className={cn(
                          "py-1.5 pr-2 text-right tabular-nums",
                          provider.requests - provider.errors <
                            provider.requests * 0.9 && "text-warning"
                        )}
                      >
                        {formatPercent(
                          provider.requests - provider.errors,
                          provider.requests
                        )}
                      </td>
                      <td className="text-muted-foreground py-1.5 pr-2 text-right tabular-nums">
                        {formatMs(provider.averageMs)}
                      </td>
                      <td className="py-1.5 pr-3.5 text-right tabular-nums">
                        {formatMoney(provider.cost)}
                      </td>
                      <td className="py-1.5 pr-3.5 text-right">
                        <HealthChip
                          requests={provider.requests}
                          errors={provider.errors}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground px-3.5 py-5 text-center text-xs">
              No provider traffic in this period.
            </p>
          )}
        </Panel>
      </section>

      <section id="analytics-models" className="scroll-mt-20">
        <Panel
          title="Model performance"
          hint="Requests, failures, reply time and spend for each model"
          flush
          action={
            <div className="flex flex-wrap items-center gap-1.5">
              <label className="relative min-w-0 flex-1 sm:flex-none">
                <span className="sr-only">Search models</span>
                <Search
                  aria-hidden
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2"
                  strokeWidth={1.8}
                />
                <Input
                  value={modelQuery}
                  onChange={(event) => setModelQuery(event.target.value)}
                  placeholder="Search"
                  className="h-7 pointer-coarse:min-h-11 w-32 rounded-full pl-6 text-xs sm:w-44"
                />
              </label>
              <AdminSelect
                value={modelSort}
                onValueChange={(v) => setModelSort(v as typeof modelSort)}
                options={[
                  { value: "requests", label: "Requests" },
                  { value: "errors", label: "Errors" },
                  { value: "cost", label: "Spend" },
                  { value: "latency", label: "Reply time" },
                ]}
                aria-label="Sort models"
                className="h-7 pointer-coarse:min-h-11 w-auto rounded-full px-2.5 text-xs"
              />
            </div>
          }
        >
          {filteredModels.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr className="border-border/50 border-b">
                    <th scope="col" className="px-3.5 py-1.5 font-medium">Model</th>
                    <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                      Requests
                    </th>
                    <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                      Errors
                    </th>
                    <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                      Success
                    </th>
                    <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                      Avg reply
                    </th>
                    <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                      Tokens
                    </th>
                    <th scope="col" className="py-1.5 pr-3.5 text-right font-medium">
                      Spend
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredModels.map((model) => (
                    <tr
                      key={model.id}
                      className="border-border/40 border-b last:border-0"
                    >
                      <td className="max-w-[18rem] px-3.5 py-1.5">
                        <p className="truncate font-medium" title={nameById[model.id] ?? model.id}>
                          {nameById[model.id] ?? model.id}
                        </p>
                        <p className="text-muted-foreground truncate text-xs" title={`${model.id} · ${model.provider}`}>
                          {model.id} · {model.provider}
                        </p>
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {formatNumber(model.requests)}
                      </td>
                      <td
                        className={cn(
                          "py-1.5 pr-2 text-right tabular-nums",
                          model.errors > 0 && "text-warning"
                        )}
                      >
                        {formatNumber(model.errors)}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {formatPercent(
                          model.requests - model.errors,
                          model.requests
                        )}
                      </td>
                      <td className="text-muted-foreground py-1.5 pr-2 text-right tabular-nums">
                        {formatMs(model.averageMs)}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {compactNumber(model.tokensIn + model.tokensOut)}
                      </td>
                      <td className="py-1.5 pr-3.5 text-right tabular-nums">
                        {formatMoney(model.cost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground px-3.5 py-5 text-center text-xs">
              No model traffic matches this search.
            </p>
          )}
        </Panel>
      </section>

      <p className="text-muted-foreground flex items-start gap-1.5 text-xs leading-4">
        <AlertTriangle className="mt-0.5 size-3 shrink-0" strokeWidth={1.8} />
        Every number is read from the owner API for the selected range. Provider
        health is derived from the model records, not a separate synthetic
        probe, and top spenders are all-time because that is how the API reports
        them.
      </p>
    </div>
  )
}

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <AnalyticsContent />
    </Suspense>
  )
}
