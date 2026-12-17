"use client"

import { AdminEmpty, AdminQueryError } from "@/app/admin/admin-state"
import { Chip, Panel } from "@/app/admin/admin-ui"
import { useAdminOAuthAudit } from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import { formatDate } from "@/lib/admin/format"
import { KeyRound, Loader2 } from "lucide-react"
import Link from "next/link"
import { useState } from "react"

/**
 * Google sign-in links made before links were time-stamped can't prove the
 * person who linked Google owned the account then. One on an account that
 * also has a password is the classic takeover shape, so those are listed
 * first. Nothing is revoked here: the owner decides account by account.
 */
export function GoogleSignInReview() {
  const [run, setRun] = useState(false)
  const audit = useAdminOAuthAudit(run)
  const risky = (audit.data?.links ?? [])
    .filter((l) => l.legacy)
    .sort((a, b) => Number(b.hasPassword) - Number(a.hasPassword))

  return (
    <Panel
      title="Google sign-in review"
      hint="Accounts linked to Google before links were recorded with a date. Review the ones that also have a password first."
      action={
        <Button
          size="sm"
          variant="outline"
          className="h-7 pointer-coarse:min-h-11 rounded-full px-3 text-xs"
          disabled={audit.isFetching}
          onClick={() => (run ? void audit.refetch() : setRun(true))}
        >
          {audit.isFetching && <Loader2 className="size-3.5 animate-spin" />}
          {run ? "Run again" : "Run review"}
        </Button>
      }
      flush
    >
      {!run ? (
        <p className="text-muted-foreground px-4 py-3.5 text-sm sm:px-5">
          The review checks every account, so it runs only when you ask.
        </p>
      ) : audit.isPending ? (
        <p className="text-muted-foreground flex items-center gap-2 px-4 py-3.5 text-sm sm:px-5">
          <Loader2 className="size-3.5 animate-spin" /> Checking accounts…
        </p>
      ) : audit.isError ? (
        <div className="p-4">
          <AdminQueryError error={audit.error} onRetry={() => audit.refetch()} />
        </div>
      ) : (
        <>
          <p className="text-muted-foreground border-border/50 border-b px-4 py-3 text-sm sm:px-5">
            {audit.data.total} Google-linked{" "}
            {audit.data.total === 1 ? "account" : "accounts"} ·{" "}
            {audit.data.legacy} without a link date ·{" "}
            <span className={audit.data.passwordLegacy ? "text-warning font-medium" : undefined}>
              {audit.data.passwordLegacy} of those with a password
            </span>
          </p>
          {risky.length === 0 ? (
            <div className="p-4">
              <AdminEmpty icon={KeyRound} title="Nothing to review" detail="Every Google link has a recorded date." />
            </div>
          ) : (
            <ul className="divide-border/50 max-h-96 divide-y overflow-y-auto">
              {risky.slice(0, 200).map((link) => (
                <li key={link.username} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5">
                  <div className="min-w-0">
                    <Link href={`/admin/users/${encodeURIComponent(link.username)}`} className="text-sm font-medium underline-offset-4 hover:underline">
                      @{link.username}
                    </Link>
                    <p className="text-muted-foreground truncate text-xs">
                      {link.email ?? "No email"} · account from {formatDate(link.created)}
                    </p>
                  </div>
                  {link.hasPassword ? <Chip tone="warning">Also has a password</Chip> : <Chip>Google only</Chip>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Panel>
  )
}
