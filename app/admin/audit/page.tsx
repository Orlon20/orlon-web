"use client"

import { useAdminPermissions } from "@/app/admin/admin-permissions"
import {
  AdminEmpty,
  AdminQueryError,
  AdminSkeleton,
} from "@/app/admin/admin-state"
import { Chip, PageHead, Panel, SectionLocked } from "@/app/admin/admin-ui"
import { useAdminAudit, useSecurityAudit } from "@/app/admin/use-admin"
import { formatDateTime } from "@/lib/admin/format"
import { History, ShieldCheck } from "lucide-react"
import { useMemo } from "react"

function actionLabel(action: string) {
  return action
    .replaceAll(".", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function detailText(detail: Record<string, unknown> | null) {
  if (!detail) return ""
  const permissions = detail.permissions
  if (Array.isArray(permissions)) {
    return permissions
      .filter((value): value is string => typeof value === "string")
      .map((value) => actionLabel(value))
      .join(", ")
  }
  if (typeof detail.status === "number" && typeof detail.method === "string") {
    return `${detail.method} · ${detail.status}`
  }
  if (typeof detail.provider === "string") {
    const parts = [detail.provider]
    if (typeof detail.generateModel === "string" && detail.generateModel) {
      parts.push(detail.generateModel)
    }
    if (typeof detail.editModel === "string" && detail.editModel) {
      parts.push(`edit: ${detail.editModel}`)
    }
    return parts.join(" · ")
  }
  if (typeof detail.version === "string") {
    return typeof detail.channel === "string"
      ? `v${detail.version} (${detail.channel})`
      : `v${detail.version}`
  }
  if (typeof detail.username === "string" && detail.username) {
    return `@${detail.username}`
  }
  if (typeof detail.reason === "string") return detail.reason
  if (typeof detail.count === "number") return `${detail.count}`
  return ""
}

export default function AuditPage() {
  const { can, isOwner } = useAdminPermissions()
  const allowed = can("audit.view")
  const audit = useAdminAudit(allowed)
  const security = useSecurityAudit(isOwner)

  const entries = useMemo(
    () => [...(audit.data?.log ?? [])].sort((a, b) => (b.t ?? 0) - (a.t ?? 0)),
    [audit.data]
  )

  if (!allowed) {
    return (
      <SectionLocked
        title="Audit log"
        detail="Ask the owner to add the audit log to your admin access."
      />
    )
  }

  return (
    <div className="space-y-4">
      <PageHead
        title="Audit log"
        description="A record of every change made from the owner console."
      />

      {audit.isPending ? (
        <AdminSkeleton rows={5} />
      ) : audit.isError ? (
        <AdminQueryError error={audit.error} onRetry={() => audit.refetch()} />
      ) : entries.length === 0 ? (
        <AdminEmpty
          icon={History}
          title="Nothing has been changed yet"
          detail="Plan changes, resets, suspensions, and platform switches will appear here."
        />
      ) : (
        <div className="border-border/60 bg-card overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead className="bg-background/35 text-muted-foreground">
              <tr className="border-border/50 border-b">
                <th scope="col" className="w-[180px] px-4 py-2.5 font-medium">When</th>
                <th scope="col" className="px-3 py-2.5 font-medium">What changed</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => (
                <tr
                  key={`${entry.t}-${index}`}
                  className="border-border/40 hover:bg-accent/35 border-b transition-colors last:border-0"
                >
                  <td className="text-muted-foreground px-4 py-2.5 whitespace-nowrap tabular-nums">
                    {formatDateTime(entry.t)}
                  </td>
                  <td className="px-3 py-2.5">{entry.what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isOwner && (
        <Panel
          title="Security log"
          hint="Hash-chained authentication and administrator events"
          action={
            security.data ? (
              <Chip tone={security.data.verified ? "success" : "danger"}>
                <ShieldCheck className="size-3" strokeWidth={2} />
                {security.data.verified ? "Chain intact" : "Chain broken"}
              </Chip>
            ) : null
          }
          flush
        >
          {security.isPending ? (
            <div className="space-y-2 p-3.5">
              <div className="bg-muted/40 h-8 pointer-coarse:min-h-11 animate-pulse rounded-md" />
              <div className="bg-muted/40 h-8 pointer-coarse:min-h-11 animate-pulse rounded-md" />
            </div>
          ) : security.isError ? (
            <div className="p-3.5">
              <AdminQueryError
                error={security.error}
                onRetry={() => security.refetch()}
              />
            </div>
          ) : !security.data?.entries.length ? (
            <p className="text-muted-foreground px-3.5 py-5 text-center text-xs">
              No security events yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr className="border-border/50 border-b">
                    <th scope="col" className="w-[150px] px-3.5 py-2 font-medium">When</th>
                    <th scope="col" className="px-3 py-2 font-medium">Event</th>
                    <th scope="col" className="px-3 py-2 font-medium">Actor</th>
                    <th scope="col" className="px-3 py-2 font-medium">Detail</th>
                    <th scope="col" className="w-[70px] px-3.5 py-2 text-right font-medium">
                      Seq
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {security.data.entries.map((entry) => (
                    <tr
                      key={entry.seq}
                      className="border-border/40 border-b last:border-0"
                    >
                      <td className="text-muted-foreground px-3.5 py-2 whitespace-nowrap tabular-nums">
                        {formatDateTime(entry.at)}
                      </td>
                      <td className="px-3 py-2 font-medium">
                        {actionLabel(entry.action)}
                      </td>
                      <td className="text-muted-foreground px-3 py-2">
                        @{entry.actorUsername}
                      </td>
                      {(() => {
                        const summary = [entry.target, detailText(entry.detail)]
                          .filter(Boolean)
                          .join(" · ")
                        return (
                          <td
                            className="text-muted-foreground max-w-[220px] px-3 py-2 [overflow-wrap:anywhere]"
                            title={summary || undefined}
                          >
                            <span className="line-clamp-2">{summary || "—"}</span>
                          </td>
                        )
                      })()}
                      <td className="text-muted-foreground px-3.5 py-2 text-right tabular-nums">
                        {entry.seq}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {security.data && !security.data.verified && (
            <p className="text-destructive border-border/50 border-t px-3.5 py-2 text-xs">
              The hash chain broke at entry {security.data.brokenAt}. Treat this
              log as untrusted until it is investigated.
            </p>
          )}
          {security.data && (
            <p className="text-muted-foreground border-border/50 border-t px-3.5 py-2 text-xs">
              {security.data.total} entries · each line includes the hash of the
              line before it
            </p>
          )}
        </Panel>
      )}
    </div>
  )
}
