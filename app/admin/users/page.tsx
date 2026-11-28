"use client"

import { useAdminPermissions } from "@/app/admin/admin-permissions"
import {
  AdminEmpty,
  AdminQueryError,
  AdminSkeleton,
} from "@/app/admin/admin-state"
import { Chip, PageHead, SectionLocked, UserAvatar } from "@/app/admin/admin-ui"
import {
  useAdminAction,
  useAdminAdmins,
  useAdminUsers,
} from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  countryOf,
  displayName,
  formatAgo,
  formatDate,
  formatMoney,
  formatNumber,
  isSuspended,
  PLAN_LABEL,
  planOf,
  signInMethods,
} from "@/lib/admin/format"
import type { AdminPlan, AdminUser } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { Loader2, Search, ShieldCheck, Users } from "lucide-react"
import Link from "next/link"
import { useDeferredValue, useState } from "react"

/** How they sign in, where they are and how much they have used, in one quiet line. */
function AccountMeta({ user }: { user: AdminUser }) {
  const chats = Number(user.chats) || 0
  const parts = [
    ...signInMethods(user),
    countryOf(user),
    chats ? `${formatNumber(chats)} chat${chats === 1 ? "" : "s"}` : null,
  ].filter((part): part is string => Boolean(part))
  if (!parts.length) return null
  return (
    <span className="text-muted-foreground/70 block truncate text-[9px]">
      {parts.join(" · ")}
    </span>
  )
}

type PlanFilter = "all" | AdminPlan
type StatusFilter = "all" | "active" | "suspended"

const selectClass =
  "border-input bg-background text-foreground focus-visible:ring-ring h-8 rounded-full border px-2.5 text-[11px] outline-none focus-visible:ring-[3px]"

function BulkPlanDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const action = useAdminAction()
  const [names, setNames] = useState("")
  const [plan, setPlan] = useState<AdminPlan>("plus")
  const [days, setDays] = useState("30")
  const [result, setResult] = useState<string | null>(null)

  const apply = async () => {
    setResult(null)
    const users = [
      ...new Set(
        names
          .split(/[\s,]+/)
          .map((name) => name.trim().replace(/^@/, "").toLowerCase())
          .filter(Boolean)
      ),
    ].slice(0, 200)
    const data = await action.mutateAsync({
      path: "/users/plan",
      body: { users, plan, days: Number(days) },
    })
    setResult(
      `Updated ${Number((data as { updated?: number })?.updated ?? users.length)} account${users.length === 1 ? "" : "s"}.`
    )
    setNames("")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Bulk plan</DialogTitle>
          <DialogDescription>
            Give the same plan to several accounts at once. Names are usernames,
            separated by spaces or commas.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Textarea
            value={names}
            onChange={(event) => setNames(event.target.value)}
            rows={3}
            placeholder="alex, sam, taylor"
            className="min-h-20 text-[12px]"
            disabled={action.isPending}
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-[11px]">
              <span className="text-muted-foreground">Plan</span>
              <select
                value={plan}
                onChange={(event) => setPlan(event.target.value as AdminPlan)}
                className={selectClass}
                disabled={action.isPending}
              >
                <option value="free">Free</option>
                <option value="go">Go</option>
                <option value="plus">Plus</option>
                <option value="pro">Pro</option>
              </select>
            </label>
            <label className="grid gap-1 text-[11px]">
              <span className="text-muted-foreground">For</span>
              <select
                value={days}
                onChange={(event) => setDays(event.target.value)}
                className={selectClass}
                disabled={action.isPending || plan === "free"}
              >
                <option value="0">Until changed</option>
                <option value="7">7 days</option>
                <option value="30">30 days</option>
                <option value="90">90 days</option>
                <option value="365">1 year</option>
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="h-8 rounded-full px-4 text-[11px]"
              onClick={apply}
              disabled={!names.trim() || action.isPending}
            >
              {action.isPending && (
                <Loader2 className="size-3.5 animate-spin" />
              )}
              Apply plan
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 rounded-full px-3 text-[11px]"
              onClick={() => onOpenChange(false)}
              disabled={action.isPending}
            >
              Close
            </Button>
          </div>
          {result && (
            <p className="text-muted-foreground text-[10px]">{result}</p>
          )}
          {action.isError && (
            <p className="text-destructive text-[11px]">
              {action.error.message}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default function AccountsPage() {
  const { can, isOwner } = useAdminPermissions()
  const allowed = can("accounts.view")
  const canManage = can("accounts.manage")
  const [bulkOpen, setBulkOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [plan, setPlan] = useState<PlanFilter>("all")
  const [status, setStatus] = useState<StatusFilter>("all")
  const [adminsOnly, setAdminsOnly] = useState(false)
  const [visible, setVisible] = useState(20)
  const query = useDeferredValue(search)
  const users = useAdminUsers(query, allowed)
  const admins = useAdminAdmins(isOwner)
  const adminIds = new Set((admins.data?.admins ?? []).map((admin) => admin.id))

  if (!allowed) {
    return (
      <SectionLocked
        title="Accounts"
        detail="Ask the owner to add Accounts to your admin access."
      />
    )
  }

  const filtered = (users.data?.users ?? []).filter((user) => {
    if (plan !== "all" && planOf(user) !== plan) return false
    const suspended = isSuspended(user)
    if (status === "suspended" && !suspended) return false
    if (status === "active" && suspended) return false
    if (adminsOnly && (!user.created || !adminIds.has(String(user.created)))) {
      return false
    }
    return true
  })
  const shown = filtered.slice(0, visible)
  const remaining = Math.max(0, filtered.length - shown.length)

  return (
    <div className="space-y-4">
      <PageHead
        title="Accounts"
        description="Search people, inspect their usage, and manage access."
      />

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative w-full min-w-0 sm:w-auto sm:max-w-xs sm:flex-1">
          <span className="sr-only">Search accounts</span>
          <Search
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2"
            strokeWidth={1.8}
          />
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setVisible(20)
            }}
            placeholder="Search accounts"
            className="h-8 rounded-full pl-8 text-[12px]"
          />
        </label>
        <select
          value={plan}
          onChange={(event) => {
            setPlan(event.target.value as PlanFilter)
            setVisible(20)
          }}
          className={selectClass}
          aria-label="Filter by plan"
        >
          <option value="all">All plans</option>
          <option value="free">Free</option>
          <option value="go">Go</option>
          <option value="plus">Plus</option>
          <option value="pro">Pro</option>
        </select>
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as StatusFilter)
            setVisible(20)
          }}
          className={selectClass}
          aria-label="Filter by status"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        {isOwner && (
          <button
            type="button"
            onClick={() => {
              setAdminsOnly((value) => !value)
              setVisible(20)
            }}
            aria-pressed={adminsOnly}
            className={cn(
              "focus-visible:ring-ring inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[10px] font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]",
              adminsOnly
                ? "border-foreground/20 bg-accent text-foreground"
                : "border-border/60 text-muted-foreground hover:text-foreground"
            )}
          >
            <ShieldCheck className="size-3" strokeWidth={1.8} />
            Admins
          </button>
        )}
        {canManage && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-full px-3 text-[10px]"
            onClick={() => setBulkOpen(true)}
          >
            <Users className="size-3.5" strokeWidth={1.8} />
            Bulk plan
          </Button>
        )}
        <p className="text-muted-foreground ml-auto text-[10px] tabular-nums">
          {users.data
            ? `${formatNumber(shown.length)} shown · ${formatNumber(
                filtered.length
              )} match`
            : "Loading"}
        </p>
      </div>

      {users.isPending ? (
        <AdminSkeleton rows={5} />
      ) : users.isError ? (
        <AdminQueryError error={users.error} onRetry={() => users.refetch()} />
      ) : filtered.length === 0 ? (
        <AdminEmpty
          icon={Users}
          title="No accounts match"
          detail={
            query || plan !== "all" || status !== "all"
              ? "Try a different search or clear the filters."
              : "The first account will appear here after someone signs up."
          }
        />
      ) : (
        <>
          <div className="border-border/60 bg-card hidden overflow-x-auto rounded-lg border sm:block">
            <table className="w-full min-w-[760px] text-left text-[11px]">
              <thead className="text-muted-foreground">
                <tr className="border-border/50 border-b">
                  <th className="px-3.5 py-2 font-medium">Account</th>
                  <th className="px-2 py-2 font-medium">Plan</th>
                  <th className="px-2 py-2 font-medium">Joined</th>
                  <th className="px-2 py-2 font-medium">Last seen</th>
                  <th className="px-2 py-2 text-right font-medium">Requests</th>
                  <th className="px-2 py-2 text-right font-medium">Spend</th>
                  <th className="px-3.5 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((user) => {
                  const currentPlan = planOf(user)
                  const isAdmin = Boolean(
                    user.created && adminIds.has(String(user.created))
                  )
                  return (
                    <tr
                      key={user.username}
                      className="border-border/40 hover:bg-accent/25 border-b transition-colors last:border-0"
                    >
                      <td className="px-3.5 py-2">
                        <Link
                          href={`/admin/users/${user.username}`}
                          className="focus-visible:ring-ring flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-[3px]"
                        >
                          <UserAvatar user={user} />
                          <span className="min-w-0">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className="block truncate text-[12px] font-medium">
                                {displayName(user)}
                              </span>
                              {isAdmin && (
                                <Chip className="h-4 px-1 text-[8px] tracking-wide uppercase">
                                  Admin
                                </Chip>
                              )}
                            </span>
                            <span className="text-muted-foreground block truncate text-[10px]">
                              @{user.username}
                              {user.email ? ` · ${user.email}` : ""}
                            </span>
                            <AccountMeta user={user} />
                          </span>
                        </Link>
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={cn(
                            "inline-flex h-5 items-center rounded-full border px-1.5 text-[9px] font-medium",
                            currentPlan === "free"
                              ? "border-border/60 text-muted-foreground"
                              : "border-foreground/20 text-foreground"
                          )}
                        >
                          {PLAN_LABEL[currentPlan]}
                        </span>
                      </td>
                      <td className="text-muted-foreground px-2 py-2 tabular-nums">
                        {formatDate(user.created)}
                      </td>
                      <td className="text-muted-foreground px-2 py-2">
                        {formatAgo(user.lastSeen)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {formatNumber(user.requests)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {formatMoney(user.spend?.day)}
                      </td>
                      <td className="px-3.5 py-2">
                        <span
                          className={cn(
                            "inline-flex h-5 items-center gap-1.5 rounded-full border px-1.5 text-[9px] font-medium",
                            isSuspended(user)
                              ? "border-destructive/30 text-destructive"
                              : "border-border/60 text-muted-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              isSuspended(user)
                                ? "bg-destructive"
                                : "bg-success"
                            )}
                          />
                          {isSuspended(user) ? "Suspended" : "Active"}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-2 sm:hidden">
            {shown.map((user) => {
              const currentPlan = planOf(user)
              const isAdmin = Boolean(
                user.created && adminIds.has(String(user.created))
              )
              return (
                <Link
                  key={user.username}
                  href={`/admin/users/${user.username}`}
                  className="border-border/60 bg-card hover:bg-accent/20 focus-visible:ring-ring block rounded-lg border p-3 transition-colors outline-none focus-visible:ring-[3px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar user={user} />
                      <span className="min-w-0">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="block truncate text-[12px] font-medium">
                            {displayName(user)}
                          </span>
                          {isAdmin && (
                            <Chip className="h-4 px-1 text-[8px] tracking-wide uppercase">
                              Admin
                            </Chip>
                          )}
                        </span>
                        <span className="text-muted-foreground block truncate text-[10px]">
                          @{user.username}
                          {user.email ? ` · ${user.email}` : ""}
                        </span>
                        <AccountMeta user={user} />
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={cn(
                          "inline-flex h-5 items-center rounded-full border px-1.5 text-[9px] font-medium",
                          currentPlan === "free"
                            ? "border-border/60 text-muted-foreground"
                            : "border-foreground/20 text-foreground"
                        )}
                      >
                        {PLAN_LABEL[currentPlan]}
                      </span>
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          isSuspended(user) ? "bg-destructive" : "bg-success"
                        )}
                        aria-label={isSuspended(user) ? "Suspended" : "Active"}
                      />
                    </div>
                  </div>
                  <div className="text-muted-foreground mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-[10px]">
                    <span>
                      Joined{" "}
                      <span className="text-foreground">
                        {formatDate(user.created)}
                      </span>
                    </span>
                    <span>
                      Last seen{" "}
                      <span className="text-foreground">
                        {formatAgo(user.lastSeen)}
                      </span>
                    </span>
                    <span>
                      Requests{" "}
                      <span className="text-foreground tabular-nums">
                        {formatNumber(user.requests)}
                      </span>
                    </span>
                    <span>
                      Spend{" "}
                      <span className="text-foreground tabular-nums">
                        {formatMoney(user.spend?.day)}
                      </span>
                    </span>
                  </div>
                </Link>
              )
            })}
          </div>

          {remaining > 0 && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-full px-3 text-[11px]"
                onClick={() => setVisible((value) => value + 20)}
              >
                Show {Math.min(20, remaining)} more
                <span className="text-muted-foreground ml-1 tabular-nums">
                  {remaining} left
                </span>
              </Button>
            </div>
          )}

          {users.data && users.data.total > users.data.users.length && (
            <p className="text-muted-foreground text-center text-[10px] leading-4">
              The owner API returns the newest{" "}
              {formatNumber(users.data.users.length)} accounts. Search to find
              older people.
            </p>
          )}
        </>
      )}
      <BulkPlanDialog open={bulkOpen} onOpenChange={setBulkOpen} />
    </div>
  )
}
