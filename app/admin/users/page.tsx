"use client"

import { useAdminPermissions } from "@/app/admin/admin-permissions"
import {
  AdminEmpty,
  AdminQueryError,
  AdminSkeleton,
} from "@/app/admin/admin-state"
import { AdminSelect, Chip, PageHead, SectionLocked, UserAvatar } from "@/app/admin/admin-ui"
import {
  useAdminAction,
  useAdminAdmins,
  useAdminUsers,
} from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { StatusMark } from "@/components/ui/status-mark"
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
  csvDate,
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
import { csvCell } from "@/lib/admin/format"
import type { AdminPlan, AdminUser } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { Download, Loader2, Search, ShieldCheck, Users } from "lucide-react"
import Link from "next/link"
import { useDeferredValue, useEffect, useState } from "react"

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
    <span className="text-muted-foreground/70 block truncate text-xs">
      {parts.join(" · ")}
    </span>
  )
}

type PlanFilter = "all" | AdminPlan
type StatusFilter = "all" | "active" | "suspended"

const PAGE = 50

/** The accounts that match, as a CSV the owner can open in a spreadsheet. */
function exportCsv(users: AdminUser[]) {
  const rows = [
    ["username", "name", "email", "plan", "joined", "last seen", "requests", "chats", "status"],
    ...users.map((user) => [
      user.username,
      displayName(user),
      user.email ?? "",
      PLAN_LABEL[planOf(user)],
      csvDate(user.created),
      csvDate(user.lastSeen),
      String(user.requests ?? 0),
      String(user.chats ?? 0),
      isSuspended(user) ? "suspended" : "active",
    ]),
  ]
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n")
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
  link.download = `orlon-accounts-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  // Safari reads the address after the click; freeing it at once cancels the download.
  const href = link.href
  window.setTimeout(() => URL.revokeObjectURL(href), 60_000)
}

const selectClass =
  "border-input bg-background text-foreground focus-visible:ring-ring h-8 pointer-coarse:min-h-11 rounded-full border px-2.5 text-xs outline-none focus-visible:ring-[3px]"

function BulkPlanDialog({
  onClose,
  accounts,
  initialSelected,
  onClearSelection,
}: {
  onClose: () => void
  accounts: AdminUser[]
  initialSelected: string[]
  onClearSelection: () => void
}) {
  const action = useAdminAction()
  const [picked, setPicked] = useState<Set<string>>(() => new Set(initialSelected))
  const [filterText, setFilterText] = useState("")
  const [pasteMode, setPasteMode] = useState(false)
  const [names, setNames] = useState("")
  const [plan, setPlan] = useState<AdminPlan>("plus")
  const [days, setDays] = useState("30")
  const [result, setResult] = useState<string | null>(null)

  const visibleAccounts = accounts.filter((acc) => {
    const q = filterText.trim().toLowerCase()
    if (!q) return true
    return `${acc.username} ${acc.name ?? ""} ${acc.email ?? ""}`
      .toLowerCase()
      .includes(q)
  })

  const toggleUser = (username: string) => {
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(username)) next.delete(username)
      else next.add(username)
      return next
    })
  }

  const pastedUsers = [
    ...new Set(
      names
        .split(/[\s,]+/)
        .map((name) => name.trim().replace(/^@/, "").toLowerCase())
        .filter(Boolean)
    ),
  ]

  const allTargets = [...new Set([...picked, ...pastedUsers])]
  // The owner API changes at most 200 accounts per request.
  const targetUsers = allTargets.slice(0, 200)

  const apply = async () => {
    if (!targetUsers.length || action.isPending) return
    setResult(null)
    try {
      const data = await action.mutateAsync({
        path: "/users/manual-access",
        body: {
          users: targetUsers,
          plan,
          days: plan === "free" ? 0 : Number(days),
        },
      })
      const count = Number((data as { updated?: number })?.updated ?? targetUsers.length)
      setResult(`Updated manual access for ${count} account${count === 1 ? "" : "s"}.`)
      const rest = allTargets.slice(200)
      setPicked(new Set(rest))
      setNames("")
      if (!rest.length) onClearSelection()
    } catch {
      // Action error is rendered in the dialog.
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !action.isPending) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Bulk manual access</DialogTitle>
          <DialogDescription>
            Give selected accounts the same manual access.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Input
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter accounts"
                aria-label="Filter accounts"
                className="h-8 pointer-coarse:min-h-11 text-[12px] pointer-coarse:text-base"
                disabled={action.isPending}
              />
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 pointer-coarse:min-h-11 shrink-0 px-2.5 text-xs"
                onClick={() =>
                  setPicked((prev) => new Set([...prev, ...visibleAccounts.map((a) => a.username)]))
                }
                disabled={action.isPending || visibleAccounts.length === 0}
              >
                Select all
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 pointer-coarse:min-h-11 shrink-0 px-2 text-xs"
                onClick={() => setPicked(new Set())}
                disabled={action.isPending || picked.size === 0}
              >
                Clear
              </Button>
            </div>

            <div className="border-border/60 bg-background/50 max-h-48 divide-y divide-border/40 overflow-y-auto rounded-lg border">
              {visibleAccounts.length === 0 ? (
                <p className="text-muted-foreground p-3 text-center text-xs">
                  No matching accounts.
                </p>
              ) : (
                visibleAccounts.slice(0, 200).map((acc) => {
                  const checked = picked.has(acc.username)
                  const currentPlan = planOf(acc)
                  return (
                    <label
                      key={acc.username}
                      className="hover:bg-accent/50 flex cursor-pointer items-center justify-between gap-2.5 px-2.5 py-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleUser(acc.username)}
                          disabled={action.isPending}
                        />
                        <span className="min-w-0 truncate font-medium">
                          {displayName(acc)}
                        </span>
                        <span className="text-muted-foreground truncate text-xs">
                          @{acc.username}
                        </span>
                      </span>
                      <span className="text-muted-foreground shrink-0 text-xs">
                        {PLAN_LABEL[currentPlan]}
                      </span>
                    </label>
                  )
                })
              )}
            </div>
            {visibleAccounts.length > 200 && (
              <p className="text-muted-foreground text-xs">
                Showing 200 of {formatNumber(visibleAccounts.length)}. Filter to find others.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setPasteMode((v) => !v)}
            className="text-muted-foreground hover:text-foreground text-xs underline-offset-2 hover:underline"
          >
            {pasteMode ? "Hide username paste box" : "Or paste usernames manually"}
          </button>

          {pasteMode && (
            <Textarea
              value={names}
              onChange={(event) => setNames(event.target.value)}
              rows={2}
              placeholder="alex, sam, taylor"
              aria-label="Usernames to grant"
              className="min-h-14 text-[12px] pointer-coarse:text-base"
              disabled={action.isPending}
            />
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-xs">
              <span className="text-muted-foreground">Plan</span>
              <AdminSelect
                value={plan}
                onValueChange={(v) => setPlan(v as AdminPlan)}
                aria-label="Plan"
                options={[
                  { value: "free", label: "No manual grant" },
                  { value: "go", label: "Go" },
                  { value: "plus", label: "Plus" },
                  { value: "pro", label: "Pro" },
                ]}
                disabled={action.isPending}
              />
            </label>
            <label className="grid gap-1 text-xs">
              <span className="text-muted-foreground">For</span>
              <AdminSelect
                value={days}
                onValueChange={setDays}
                aria-label="Access duration"
                options={[
                  { value: "0", label: "Until changed" },
                  { value: "7", label: "7 days" },
                  { value: "30", label: "30 days" },
                  { value: "90", label: "90 days" },
                  { value: "365", label: "1 year" },
                ]}
                disabled={action.isPending || plan === "free"}
              />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="h-8 pointer-coarse:min-h-11 rounded-full px-4 text-xs"
              onClick={apply}
              disabled={targetUsers.length === 0 || action.isPending}
            >
              {action.isPending && (
                <Loader2 className="size-3.5 animate-spin" />
              )}
              Apply to {targetUsers.length} account{targetUsers.length === 1 ? "" : "s"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs"
              onClick={onClose}
              disabled={action.isPending}
            >
              Close
            </Button>
          </div>
          {allTargets.length > 200 && (
            <p className="text-muted-foreground text-xs">
              {formatNumber(allTargets.length)} selected. The first 200 change now; apply again for the rest.
            </p>
          )}
          {result && (
            <p className="text-emerald-500 text-xs">{result}</p>
          )}
          {action.isError && (
            <p className="text-destructive text-xs">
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
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState("")
  const [plan, setPlan] = useState<PlanFilter>("all")
  const [status, setStatus] = useState<StatusFilter>("all")
  const [adminsOnly, setAdminsOnly] = useState(false)
  const [visible, setVisible] = useState(PAGE)
  const query = useDeferredValue(search)
  const users = useAdminUsers(query, allowed)
  const admins = useAdminAdmins(isOwner)
  const adminIds = new Set([
    ...(admins.data?.owners ?? []),
    ...(admins.data?.admins ?? []).map((admin) => admin.id),
  ])

  if (!allowed) {
    return (
      <SectionLocked
        title="Accounts"
        detail="Ask the owner to add Accounts to your admin access."
      />
    )
  }

  // Sign-ups between two pages shift the offsets, so one account can arrive twice.
  const loaded = [
    ...new Map(
      (users.data?.pages ?? [])
        .flatMap((page) => page.users)
        .map((user) => [user.username, user])
    ).values(),
  ]
  const total = users.data?.pages.at(-1)?.total ?? 0
  const loading = users.hasNextPage && !users.isFetchNextPageError
  const incomplete = loaded.length < total
  const stalled = users.isFetchNextPageError || (!users.hasNextPage && incomplete)
  const exportReady = !users.isFetching && !users.isError && !users.hasNextPage && !incomplete && query === search && (!adminsOnly || admins.isSuccess)
  const filtered = loaded.filter((user) => {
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
              setVisible(PAGE)
            }}
            placeholder="Search accounts"
            className="h-8 pointer-coarse:min-h-11 rounded-full pl-8 text-[12px] pointer-coarse:text-base"
          />
        </label>
        <AdminSelect
          value={plan}
          onValueChange={(v) => {
            setPlan(v as PlanFilter)
            setVisible(PAGE)
          }}
          options={[
            { value: "all", label: "All plans" },
            { value: "free", label: "Free" },
            { value: "go", label: "Go" },
            { value: "plus", label: "Plus" },
            { value: "pro", label: "Pro" },
          ]}
          className="w-auto rounded-full px-3 text-xs"
          aria-label="Filter by plan"
        />
        <AdminSelect
          value={status}
          onValueChange={(v) => {
            setStatus(v as StatusFilter)
            setVisible(PAGE)
          }}
          options={[
            { value: "all", label: "All statuses" },
            { value: "active", label: "Active" },
            { value: "suspended", label: "Suspended" },
          ]}
          className="w-auto rounded-full px-3 text-xs"
          aria-label="Filter by status"
        />
        {isOwner && (
          <button
            type="button"
            onClick={() => {
              setAdminsOnly((value) => !value)
              setVisible(PAGE)
            }}
            aria-pressed={adminsOnly}
            className={cn(
              "focus-visible:ring-ring inline-flex h-8 pointer-coarse:min-h-11 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]",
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
            variant={selectedUsers.size > 0 ? "default" : "outline"}
            className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs"
            onClick={() => setBulkOpen(true)}
          >
            <Users className="size-3.5" strokeWidth={1.8} />
            {selectedUsers.size > 0
              ? `Bulk plan (${selectedUsers.size})`
              : "Bulk plan"}
          </Button>
        )}
        {canManage && filtered.length > 0 && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs"
            onClick={() => exportCsv(filtered)}
            disabled={!exportReady}
            title={!exportReady ? "Available once every matching account has loaded" : undefined}
          >
            <Download className="size-3.5" strokeWidth={1.8} />
            Export CSV
          </Button>
        )}
        <p
          className="text-muted-foreground ml-auto inline-flex items-center gap-1.5 text-xs tabular-nums"
          aria-live="polite"
        >
          {!users.data ? (
            "Loading"
          ) : loading ? (
            <>
              <Loader2 className="size-3 animate-spin" strokeWidth={1.8} />
              Loading {formatNumber(loaded.length)} of {formatNumber(total)}
            </>
          ) : stalled ? (
            `Loaded ${formatNumber(loaded.length)} of ${formatNumber(total)} accounts`
          ) : (
            `${formatNumber(filtered.length)} of ${formatNumber(loaded.length)} accounts`
          )}
        </p>
      </div>

      {users.isPending ? (
        <AdminSkeleton rows={5} />
      ) : users.isError && !users.isFetchNextPageError ? (
        <AdminQueryError error={users.error} onRetry={() => users.refetch()} />
      ) : filtered.length === 0 && !stalled ? (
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
          <div className="border-border/60 bg-card hidden overflow-x-auto rounded-xl border @4xl:block">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="text-muted-foreground">
                <tr className="border-border/50 border-b">
                  {canManage && (
                    <th scope="col" className="w-8 pl-3.5 py-2">
                      <Checkbox
                        aria-label="Select all visible accounts"
                        checked={
                          shown.length > 0 &&
                          shown.every((u) => selectedUsers.has(u.username))
                        }
                        onCheckedChange={(checked) => {
                          setSelectedUsers((prev) => {
                            const next = new Set(prev)
                            for (const u of shown) {
                              if (checked) next.add(u.username)
                              else next.delete(u.username)
                            }
                            return next
                          })
                        }}
                      />
                    </th>
                  )}
                  <th scope="col" className="px-3.5 py-2 font-medium">Account</th>
                  <th scope="col" className="px-2 py-2 font-medium">Plan</th>
                  <th scope="col" className="px-2 py-2 font-medium">Joined</th>
                  <th scope="col" className="px-2 py-2 font-medium">Last seen</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Requests</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Spend</th>
                  <th scope="col" className="px-3.5 py-2 font-medium">Status</th>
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
                      className="border-border/40 hover:bg-accent focus-within:bg-accent border-b transition-colors last:border-0"
                    >
                      {canManage && (
                        <td className="w-8 pl-3.5 py-2">
                          <Checkbox
                            aria-label={`Select @${user.username}`}
                            checked={selectedUsers.has(user.username)}
                            onCheckedChange={(checked) => {
                              setSelectedUsers((prev) => {
                                const next = new Set(prev)
                                if (checked) next.add(user.username)
                                else next.delete(user.username)
                                return next
                              })
                            }}
                          />
                        </td>
                      )}
                      <td className="px-3.5 py-2">
                        <Link
                          href={`/admin/users/${encodeURIComponent(user.username)}`}
                          className="focus-visible:ring-ring flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-[3px]"
                        >
                          <UserAvatar user={user} />
                          <span className="min-w-0">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className="block truncate text-[12px] font-medium">
                                {displayName(user)}
                              </span>
                              {isAdmin && (
                                <Chip className="h-4 px-1.5 text-[11px]">Admin</Chip>
                              )}
                            </span>
                            <span className="text-muted-foreground block truncate text-xs">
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
                            "inline-flex h-5 items-center rounded-full border px-1.5 text-xs font-medium",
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
                        <StatusMark
                          tone={isSuspended(user) ? "down" : "live"}
                                                    label={isSuspended(user) ? "Suspended" : "Active"}
                          className={cn(
                            "h-5 rounded-full border px-1.5 text-xs font-medium",
                            isSuspended(user)
                              ? "border-destructive/30 text-destructive"
                              : "border-border/60 text-muted-foreground"
                          )}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-2 @4xl:hidden">
            {shown.map((user) => {
              const currentPlan = planOf(user)
              const isAdmin = Boolean(
                user.created && adminIds.has(String(user.created))
              )
              return (
                <Link
                  key={user.username}
                  href={`/admin/users/${encodeURIComponent(user.username)}`}
                  className="border-border/60 bg-card hover:bg-accent focus-visible:ring-ring block rounded-lg border p-3 transition-colors outline-none focus-visible:ring-[3px]"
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
                            <Chip className="h-4 px-1.5 text-[11px]">Admin</Chip>
                          )}
                        </span>
                        <span className="text-muted-foreground block truncate text-xs">
                          @{user.username}
                          {user.email ? ` · ${user.email}` : ""}
                        </span>
                        <AccountMeta user={user} />
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={cn(
                          "inline-flex h-5 items-center rounded-full border px-1.5 text-xs font-medium",
                          currentPlan === "free"
                            ? "border-border/60 text-muted-foreground"
                            : "border-foreground/20 text-foreground"
                        )}
                      >
                        {PLAN_LABEL[currentPlan]}
                      </span>
                      <StatusMark
                        tone={isSuspended(user) ? "down" : "live"}
                                                label={isSuspended(user) ? "Suspended" : "Active"}
                        className="text-muted-foreground text-xs"
                      />
                    </div>
                  </div>
                  <div className="text-muted-foreground mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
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
            <div className="flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs"
                onClick={() => setVisible((value) => value + PAGE)}
              >
                Show {Math.min(PAGE, remaining)} more
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs"
                onClick={() => setVisible(filtered.length)}
              >
                Show all {formatNumber(filtered.length)}
              </Button>
            </div>
          )}

          {stalled && (
            <div className="text-muted-foreground flex items-center justify-center gap-2 text-xs">
              <span>
                Loaded {formatNumber(loaded.length)} of {formatNumber(total)} accounts. The rest didn&apos;t load.
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-7 min-h-11 rounded-full px-3 text-xs md:min-h-7"
                onClick={() => void (users.hasNextPage ? users.fetchNextPage() : users.refetch())}
              >
                Try again
              </Button>
            </div>
          )}
        </>
      )}
      {bulkOpen && (
        <BulkPlanDialog
          onClose={() => setBulkOpen(false)}
          accounts={filtered}
          initialSelected={[...selectedUsers]}
          onClearSelection={() => setSelectedUsers(new Set())}
        />
      )}
    </div>
  )
}
