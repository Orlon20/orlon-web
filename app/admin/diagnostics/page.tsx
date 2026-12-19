"use client"

import { useAdminPermissions } from "@/app/admin/admin-permissions"
import {
  AdminEmpty,
  AdminQueryError,
  AdminSkeleton,
} from "@/app/admin/admin-state"
import {
  AdminSelect,
  Chip,
  PageHead,
  Panel,
  SectionLocked,
  StatTile,
} from "@/app/admin/admin-ui"
import {
  useAdminAction,
  useAdminDiagIssues,
  useAdminDiagSummary,
} from "@/app/admin/use-admin"
import { Input } from "@/components/ui/input"
import { formatAgo } from "@/lib/admin/format"
import type {
  AdminDiagIssue,
  AdminDiagSeverity,
  AdminDiagStatus,
} from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { Bug, CircleAlert, Smartphone, TriangleAlert } from "lucide-react"
import { useMemo, useRef, useState, type KeyboardEvent } from "react"

const RANGES = [
  { value: "24h", label: "24 hours" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
] as const
const STATUSES: { value: AdminDiagStatus | "all"; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "investigating", label: "Investigating" },
  { value: "resolved", label: "Resolved" },
  { value: "ignored", label: "Ignored" },
  { value: "all", label: "All" },
]
const SEVERITY_TONE: Record<AdminDiagSeverity, "default" | "warning" | "danger"> = {
  low: "default",
  medium: "default",
  high: "warning",
  critical: "danger",
}

const top = (map: Record<string, number> | null | undefined) =>
  Object.entries(map ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ""

/**
 * Status is a single-choice filter, not a tab strip: there is no tabpanel,
 * so `role="tablist/label"` would promise keyboard behaviour that is not
 * there. A radiogroup keeps the radios pattern — one tab stop on the checked
 * option, arrows move and check, Home/End jump to the ends.
 */
function StatusFilter({
  status,
  onChange,
}: {
  status: AdminDiagStatus | "all"
  onChange: (next: AdminDiagStatus | "all") => void
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const current = STATUSES.findIndex((s) => s.value === status)
    let next = current
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      next = (current + 1) % STATUSES.length
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (current - 1 + STATUSES.length) % STATUSES.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = STATUSES.length - 1
    else return
    event.preventDefault()
    onChange(STATUSES[next].value)
    refs.current[next]?.focus()
  }
  return (
    <div role="radiogroup" aria-label="Status" className="bg-muted/60 flex flex-wrap gap-0.5 rounded-lg p-0.5">
      {STATUSES.map((s, i) => {
        const checked = status === s.value
        return (
          <button
            key={s.value}
            ref={(node) => {
              refs.current[i] = node
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onKeyDown={onKeyDown}
            onClick={() => onChange(s.value)}
            className={cn(
              "focus-visible:ring-ring rounded-md px-2.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px]",
              checked ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {s.label}
          </button>
        )
      })}
    </div>
  )
}

function Trend({ points }: { points: { label: string; count: number }[] }) {
  const max = Math.max(1, ...points.map((p) => p.count))
  return (
    <div className="flex h-20 items-end gap-1" role="img" aria-label="Reports over time">
      {points.map((p) => (
        <div key={p.label} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <div
            title={`${p.label}: ${p.count}`}
            className={cn("w-full rounded-sm", p.count ? "bg-foreground/70" : "bg-muted")}
            style={{ height: `${Math.max(4, (p.count / max) * 100)}%` }}
          />
        </div>
      ))}
    </div>
  )
}

function IssueRow({
  issue,
  onChange,
  busy,
}: {
  issue: AdminDiagIssue
  onChange: (body: Partial<Pick<AdminDiagIssue, "status" | "severity">>) => void
  busy: boolean
}) {
  const version = top(issue.versions)
  const device = top(issue.devices)
  return (
    <li className="flex flex-col gap-2 px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
            <span className="min-w-0 truncate" title={issue.error_message || issue.error_type || "Unknown error"}>{issue.error_message || issue.error_type || "Unknown error"}</span>
            {issue.possible_regression && <Chip tone="warning">Possible regression</Chip>}
            {issue.manual_count > 0 && <Chip>Reported by someone</Chip>}
          </p>
          <p className="text-muted-foreground mt-0.5 font-mono text-[11px]">
            {issue.error_name}
            {issue.feature ? ` · ${issue.feature}` : ""}
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <AdminSelect
            aria-label="Severity"
            value={issue.severity}
            disabled={busy}
            onValueChange={(severity) => onChange({ severity: severity as AdminDiagSeverity })}
            options={[
              { value: "low", label: "Low" },
              { value: "medium", label: "Medium" },
              { value: "high", label: "High" },
              { value: "critical", label: "Critical" },
            ]}
          />
          <AdminSelect
            aria-label="Status"
            value={issue.status}
            disabled={busy}
            onValueChange={(status) => onChange({ status: status as AdminDiagStatus })}
            options={STATUSES.filter((s) => s.value !== "all")}
          />
        </div>
      </div>
      <p className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
        <span className="tabular-nums">
          {issue.occurrence_count} {issue.occurrence_count === 1 ? "report" : "reports"}
        </span>
        <span className="tabular-nums">
          {issue.install_count} {issue.install_count === 1 ? "device" : "devices"}
        </span>
        <span>last {formatAgo(Date.parse(issue.last_seen))}</span>
        {version && <span>mostly {version}</span>}
        {device && <span className="max-w-[200px] truncate">{device}</span>}
        <Chip tone={SEVERITY_TONE[issue.severity]} className="h-5">
          {issue.severity}
        </Chip>
      </p>
    </li>
  )
}

export default function DiagnosticsPage() {
  const { isOwner } = useAdminPermissions()
  const [range, setRange] = useState<"24h" | "7d" | "30d">("7d")
  const [status, setStatus] = useState<AdminDiagStatus | "all">("open")
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState("")
  const summary = useAdminDiagSummary(range, isOwner)
  const issues = useAdminDiagIssues(status, search, isOwner)
  const action = useAdminAction()
  const [error, setError] = useState<string | null>(null)
  const counts = summary.data?.counts

  const trend = useMemo(() => summary.data?.trend ?? [], [summary.data])

  if (!isOwner) {
    return (
      <SectionLocked
        title="Diagnostics"
        detail="Bug reports can contain what people typed, so only the owner can open them."
      />
    )
  }

  const update = async (fingerprint: string, body: Record<string, string>) => {
    setError(null)
    try {
      await action.mutateAsync({
        path: `/diagnostics/issue/${encodeURIComponent(fingerprint)}`,
        body,
      })
      await issues.refetch()
      await summary.refetch()
    } catch (e) {
      setError(e instanceof Error ? e.message : "That change didn't save.")
    }
  }

  return (
    <div className="space-y-5">
      <PageHead
        title="Diagnostics"
        description="Crashes and bug reports from the Orlon apps, grouped into issues. Mark what you're working on and what's fixed."
      >
        <AdminSelect
          aria-label="Range"
          value={range}
          onValueChange={(value) => setRange(value as typeof range)}
          options={RANGES}
        />
      </PageHead>

      {summary.isPending ? (
        <AdminSkeleton rows={2} />
      ) : summary.isError ? (
        <AdminQueryError error={summary.error} onRetry={() => summary.refetch()} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="grid grid-cols-2 gap-3">
            <StatTile label="Reports today" value={String(counts?.today ?? 0)} icon={Bug} />
            <StatTile label="Reports this week" value={String(counts?.week ?? 0)} icon={CircleAlert} />
            <StatTile label="Devices affected" value={String(counts?.uniqueInstalls ?? 0)} icon={Smartphone} />
            <StatTile label="Open issues" value={`${counts?.openIssues ?? 0} of ${counts?.totalIssues ?? 0}`} icon={TriangleAlert} />
          </div>
          <Panel title="Reports over time" hint={`Kept for ${summary.data.retentionDays} days.`}>
            {trend.length ? <Trend points={trend} /> : <p className="text-muted-foreground text-sm">No reports in this range.</p>}
          </Panel>
        </div>
      )}

      <Panel
        title="Issues"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusFilter
              status={status}
              onChange={setStatus}
            />
            <form
              onSubmit={(event) => {
                event.preventDefault()
                setSearch(query)
              }}
            >
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={() => setSearch(query)}
                placeholder="Search errors, versions, devices"
                aria-label="Search issues"
                className="h-8 pointer-coarse:min-h-11 w-56 text-sm"
              />
            </form>
          </div>
        }
        flush
      >
        {issues.isPending ? (
          <div className="p-4"><AdminSkeleton rows={4} /></div>
        ) : issues.isError ? (
          <div className="p-4"><AdminQueryError error={issues.error} onRetry={() => issues.refetch()} /></div>
        ) : !issues.data.issues.length ? (
          <div className="p-4">
            <AdminEmpty
              icon={Bug}
              title={status === "open" ? "No open issues" : "Nothing here"}
              detail={search ? "Nothing matches that search." : "New crashes and bug reports appear here as the apps send them."}
            />
          </div>
        ) : (
          <>
            <ul className="divide-border/50 divide-y">
              {issues.data.issues.map((issue) => (
                <IssueRow
                  key={issue.fingerprint}
                  issue={issue}
                  busy={action.isPending}
                  onChange={(body) => void update(issue.fingerprint, body as Record<string, string>)}
                />
              ))}
            </ul>
            {issues.data.total > issues.data.issues.length && (
              <p className="text-muted-foreground border-border/50 border-t px-4 py-2.5 text-xs sm:px-5">
                Showing {issues.data.issues.length} of {issues.data.total}. Search to narrow it down.
              </p>
            )}
          </>
        )}
      </Panel>

      {error && <p className="text-destructive text-sm">{error}</p>}
    </div>
  )
}
