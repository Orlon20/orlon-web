"use client"

import { AdminConfirm } from "@/app/admin/admin-confirm"
import { useAdminPermissions } from "@/app/admin/admin-permissions"
import {
  AdminEmpty,
  AdminQueryError,
  AdminSkeleton,
} from "@/app/admin/admin-state"
import { Chip, PageHead, SectionLocked } from "@/app/admin/admin-ui"
import { useAdminAction, useAdminReports } from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import { formatDateTime } from "@/lib/admin/format"
import { Flag, Loader2, MessageSquareWarning } from "lucide-react"
import Link from "next/link"
import { useState } from "react"

export default function ReportsPage() {
  const { isOwner } = useAdminPermissions()
  const reports = useAdminReports(isOwner)
  const action = useAdminAction()
  const [saved, setSaved] = useState<string | null>(null)

  if (!isOwner) {
    return (
      <SectionLocked
        title="Reports"
        detail="Reports can contain private conversation text, so only the owner can open this queue."
      />
    )
  }

  const dismiss = async (id: string) => {
    setSaved(null)
    await action.mutateAsync({ path: "/reports/dismiss", body: { id } })
    setSaved("Report dismissed.")
    await reports.refetch()
  }

  return (
    <div className="space-y-4">
      <PageHead
        title="Reports"
        description="Replies people flagged for review. Open the account or dismiss the report when it is handled."
      />

      {reports.isPending ? (
        <AdminSkeleton rows={4} />
      ) : reports.isError ? (
        <AdminQueryError
          error={reports.error}
          onRetry={() => reports.refetch()}
        />
      ) : !reports.data?.reports.length ? (
        <AdminEmpty
          icon={Flag}
          title="No reports waiting"
          detail="When someone flags a reply, it appears here with the question and answer."
        />
      ) : (
        <>
          <div className="space-y-2">
            {reports.data.reports.map((report) => (
              <article
                key={report.id}
                className="border-border/65 bg-card rounded-xl border p-4 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-[12px] font-medium">
                      <MessageSquareWarning
                        className="text-muted-foreground size-3.5"
                        strokeWidth={1.8}
                      />
                      {report.reason || "Reported reply"}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      {formatDateTime(report.t)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {report.model && <Chip>{report.model}</Chip>}
                    {report.user ? (
                      <Link
                        href={`/admin/users/${report.user}`}
                        className="text-muted-foreground hover:text-foreground text-xs underline underline-offset-4"
                      >
                        @{report.user}
                      </Link>
                    ) : (
                      <Chip>Unknown account</Chip>
                    )}
                  </div>
                </div>

                {report.ask && (
                  <p className="text-muted-foreground border-border/40 mt-2 border-l-2 pl-2 text-xs leading-5 whitespace-pre-wrap">
                    {report.ask}
                  </p>
                )}
                <p className="mt-2 max-h-40 overflow-y-auto text-xs leading-5 whitespace-pre-wrap">
                  {report.text || "No excerpt was included."}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <AdminConfirm
                    title="Dismiss this report?"
                    description="It disappears from the queue and stays out of the console. The reply itself is not changed."
                    confirmLabel="Dismiss"
                    onConfirm={() => dismiss(report.id)}
                  >
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 rounded-full px-3 text-xs"
                      disabled={action.isPending}
                    >
                      {action.isPending && (
                        <Loader2 className="size-3.5 animate-spin" />
                      )}
                      Dismiss
                    </Button>
                  </AdminConfirm>
                  <span className="text-muted-foreground font-mono text-xs">
                    {report.id}
                  </span>
                </div>
              </article>
            ))}
          </div>
          {saved && (
            <p className="text-muted-foreground text-xs">{saved}</p>
          )}
          {action.isError && (
            <p className="text-destructive text-xs">
              {action.error.message}
            </p>
          )}
        </>
      )}
    </div>
  )
}
