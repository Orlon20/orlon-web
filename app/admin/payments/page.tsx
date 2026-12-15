"use client"

import { AdminConfirm } from "@/app/admin/admin-confirm"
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
import { useAdminAction, useAdminKofi } from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatAgo, formatDate, formatDateTime, toMs } from "@/lib/admin/format"
import type { AdminKofiEntry } from "@/lib/admin/types"
import { Clock, CreditCard, Inbox, Loader2, Receipt } from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"

const PLAN = { go: "Go", plus: "Plus", pro: "Pro" } as const

/** What happened to a payment, in plain words. */
function outcome(entry: AdminKofiEntry): {
  label: string
  tone: "default" | "success" | "warning" | "danger"
} {
  switch (entry.result) {
    case "applied":
      return { label: entry.claimed ? "Assigned by hand" : "Plan applied", tone: "success" }
    case "kept":
      return { label: "Kept a higher plan", tone: "default" }
    case "duplicate":
      return { label: "Already counted", tone: "default" }
    case "missing":
      return { label: "Account not found", tone: "danger" }
    case "waiting":
      return { label: "Waiting for an account", tone: "warning" }
    case "expired":
      return { label: "Too old to apply", tone: "danger" }
    case "thanks":
      return { label: "Tip, no plan", tone: "default" }
    default:
      return { label: entry.result ? entry.result.replace(/_/g, " ") : "Recorded", tone: "default" }
  }
}

export default function PaymentsPage() {
  const { isOwner } = useAdminPermissions()
  const kofi = useAdminKofi(isOwner)
  const action = useAdminAction()
  const [assign, setAssign] = useState<{ email: string; username: string } | null>(null)
  const [test, setTest] = useState({ username: "", plan: "plus" })
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)

  // Read once: the 30-day window is relative to when the page opened.
  const [openedAt] = useState(() => Date.now())
  const totals = useMemo(() => {
    const log = kofi.data?.log ?? []
    const monthAgo = openedAt - 30 * 86_400_000
    const recent = log.filter((e) => (toMs(e.t) ?? 0) >= monthAgo && e.plan)
    return {
      month: recent.length,
      applied: recent.filter((e) => e.result === "applied" && !e.claimed).length,
      waiting: kofi.data?.waiting.reduce((n, w) => n + w.payments.length, 0) ?? 0,
      last: log[0]?.t ?? null,
    }
  }, [kofi.data, openedAt])

  if (!isOwner) {
    return (
      <SectionLocked
        title="Payments"
        detail="Payments include supporters' email addresses, so only the owner can open them."
      />
    )
  }

  const run = async (path: string, body: unknown, done: string) => {
    setMessage(null)
    try {
      const result = (await action.mutateAsync({ path, body })) as {
        result?: string
        wouldApply?: boolean
        until?: number
      }
      if (path === "/kofi/test") {
        setMessage({
          text: result?.wouldApply
            ? `A real ${PLAN[test.plan as keyof typeof PLAN]} payment would give @${test.username.replace(/^@/, "")} the plan until ${formatDate(result.until ?? null)}. Nothing was changed.`
            : "That payment would not change this account's plan. Nothing was changed.",
        })
      } else {
        setMessage({ text: done })
        setAssign(null)
      }
      await kofi.refetch()
    } catch (error) {
      setMessage({
        text: error instanceof Error ? error.message : "That didn't work. Try again.",
        error: true,
      })
    }
  }

  return (
    <div className="space-y-5">
      <PageHead
        title="Payments"
        description="Ko-fi memberships as they arrive, the ones whose email matches no account yet, and a way to assign them by hand."
      >
        {kofi.data?.page && (
          <Button asChild size="sm" variant="outline" className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs">
            <a href={kofi.data.page} target="_blank" rel="noopener noreferrer">
              Open Ko-fi page
            </a>
          </Button>
        )}
      </PageHead>

      {kofi.isPending ? (
        <AdminSkeleton rows={5} />
      ) : kofi.isError ? (
        <AdminQueryError error={kofi.error} onRetry={() => kofi.refetch()} />
      ) : (
        <>
          {!kofi.data.configured && (
            <p className="border-warning/40 text-warning rounded-lg border px-3.5 py-2.5 text-sm">
              Ko-fi isn’t connected: the verification token is not set, so
              payments can’t be checked. Set KOFI_VERIFICATION_TOKEN and point
              Ko-fi’s webhook at {kofi.data.webhook}.
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Payments, last 30 days" value={String(totals.month)} icon={Receipt} />
            <StatTile label="Applied automatically" value={String(totals.applied)} icon={CreditCard} />
            <StatTile label="Waiting for an account" value={String(totals.waiting)} icon={Inbox} />
            <StatTile label="Last payment" value={totals.last ? formatAgo(totals.last) : "None yet"} icon={Clock} />
          </div>

          <Panel
            title="Waiting for an account"
            hint="The email on the payment matches no Orlon account. Assign it once you know who paid."
            flush
          >
            {kofi.data.waiting.length === 0 ? (
              <div className="p-4">
                <AdminEmpty
                  icon={Inbox}
                  title="Nothing waiting"
                  detail="Every recent payment found its account."
                />
              </div>
            ) : (
              <ul className="divide-border/50 divide-y">
                {kofi.data.waiting.map((w) => (
                  <li key={w.email} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{w.email}</p>
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        {w.payments
                          .map((p) => `${PLAN[p.plan as keyof typeof PLAN] ?? p.plan} · ${formatDate(p.at)}`)
                          .join("  ·  ")}
                        {w.payments[0]?.from ? ` · from ${w.payments[0].from}` : ""}
                      </p>
                    </div>
                    {assign?.email === w.email ? (
                      <form
                        className="flex items-center gap-2"
                        onSubmit={(event) => event.preventDefault()}
                      >
                        <Input
                          autoFocus
                          value={assign.username}
                          onChange={(e) => setAssign({ email: w.email, username: e.target.value })}
                          placeholder="@username"
                          aria-label="Username to assign"
                          className="h-8 pointer-coarse:min-h-11 w-40 text-sm"
                        />
                        <AdminConfirm
                          title={`Give @${assign.username.replace(/^@/, "") || "…"} these payments?`}
                          description={`Every payment from ${w.email} is applied to that account, and its plan starts now. This is recorded in the audit log.`}
                          confirmLabel="Assign"
                          onConfirm={() =>
                            run(
                              "/kofi/assign",
                              { email: w.email, username: assign.username },
                              `Assigned ${w.email}'s payments to @${assign.username.replace(/^@/, "")}.`
                            )
                          }
                        >
                          <Button type="button" size="sm" className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs" disabled={!assign.username.trim() || action.isPending}>
                            {action.isPending && <Loader2 className="size-3.5 animate-spin" />}
                            Assign
                          </Button>
                        </AdminConfirm>
                        <Button type="button" size="sm" variant="ghost" className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs" onClick={() => setAssign(null)}>
                          Cancel
                        </Button>
                      </form>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs"
                        onClick={() => setAssign({ email: w.email, username: "" })}
                      >
                        Assign to an account
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Recent payments" hint="The latest 200, newest first." flush>
            {kofi.data.log.length === 0 ? (
              <div className="p-4">
                <AdminEmpty icon={Receipt} title="No payments yet" detail="Payments appear here as Ko-fi reports them." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="text-muted-foreground text-xs">
                    <tr className="border-border/50 border-b">
                      <th scope="col" className="px-4 py-2.5 font-medium sm:px-5">When</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">From</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Plan</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Account</th>
                      <th scope="col" className="px-4 py-2.5 font-medium sm:px-5">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-border/40 divide-y">
                    {kofi.data.log.slice(0, 200).map((entry, i) => {
                      const o = outcome(entry)
                      return (
                        <tr key={`${entry.tx ?? ""}-${entry.t}-${i}`}>
                          <td className="text-muted-foreground px-4 py-2.5 text-xs whitespace-nowrap sm:px-5">
                            {formatDateTime(entry.t)}
                          </td>
                          <td
                            className="max-w-[220px] px-3 py-2.5 [overflow-wrap:anywhere]"
                            title={`${entry.from || entry.email || "Unknown"}${entry.amount ? ` ${entry.amount} ${entry.currency}` : ""}`}
                          >
                            {entry.from || entry.email || "Unknown"}
                            {entry.amount && (
                              <span className="text-muted-foreground ml-1.5 text-xs tabular-nums">
                                {entry.amount} {entry.currency}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">{entry.plan ? PLAN[entry.plan] : "–"}</td>
                          <td className="px-3 py-2.5">
                            {entry.user ? (
                              <Link href={`/admin/users/${encodeURIComponent(entry.user)}`} className="underline-offset-4 hover:underline">
                                @{entry.user}
                              </Link>
                            ) : (
                              <span className="text-muted-foreground">–</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 sm:px-5">
                            <Chip tone={o.tone}>{o.label}</Chip>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel
            title="Test a payment"
            hint="See what a real payment would do to an account. It changes nothing and is not recorded as a payment."
          >
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                const cleaned = test.username.trim().replace(/^@+/, "")
                if (!cleaned || action.isPending) return
                void run("/kofi/test", { username: cleaned, plan: test.plan }, "")
              }}
            >
              <Input
                value={test.username}
                onChange={(e) => setTest((t) => ({ ...t, username: e.target.value }))}
                placeholder="@username"
                aria-label="Test username"
                className="h-8 pointer-coarse:min-h-11 w-44 text-sm"
              />
              <AdminSelect
                aria-label="Plan"
                value={test.plan}
                onValueChange={(plan) => setTest((t) => ({ ...t, plan }))}
                className="w-auto rounded-full px-3 text-xs"
                options={[
                  { value: "go", label: "Go" },
                  { value: "plus", label: "Plus" },
                  { value: "pro", label: "Pro" },
                ]}
              />
              <Button type="submit" size="sm" variant="outline" className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs" disabled={!test.username.trim().replace(/^@+/, "") || action.isPending}>
                Run test
              </Button>
            </form>
          </Panel>

          {message && (
            <p className={message.error ? "text-destructive text-sm" : "text-muted-foreground text-sm"}>
              {message.text}
            </p>
          )}
        </>
      )}
    </div>
  )
}
