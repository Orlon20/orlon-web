"use client"

import { AdminConfirm } from "@/app/admin/admin-confirm"
import { useAdminPermissions } from "@/app/admin/admin-permissions"
import { AdminQueryError, AdminSkeleton } from "@/app/admin/admin-state"
import { AdminSelect, SectionLocked, UserAvatar } from "@/app/admin/admin-ui"
import { useAdminAction, useAdminUser } from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  displayName,
  formatAgo,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  isSuspended,
  PLAN_LABEL,
  planOf,
  providerList,
  toMs,
} from "@/lib/admin/format"
import type { AdminPlan, AdminUser } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import {
  ArrowLeft,
  Ban,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  StickyNote,
  Trash2,
  TriangleAlert,
  Unlock,
  UserRoundPen,
} from "lucide-react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { AdminAccessCard } from "./admin-access"

function Card({
  title,
  hint,
  children,
  className,
}: {
  title: string
  hint?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        "border-border/60 bg-card rounded-lg border p-3.5",
        className
      )}
    >
      <h2 className="text-[13px] font-semibold tracking-tight">{title}</h2>
      {hint && (
        <p className="text-muted-foreground mt-0.5 text-xs leading-5">
          {hint}
        </p>
      )}
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="border-border/40 flex items-baseline justify-between gap-3 border-b py-2 text-[12px] last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-right font-medium">{value}</span>
    </div>
  )
}

function PlanForm({ user }: { user: AdminUser }) {
  const action = useAdminAction()
  const [plan, setPlan] = useState<AdminPlan>(user.manualGrant?.plan ?? "free")
  const [days, setDays] = useState(user.manualGrant?.until ? "keep" : "0")
  const [saved, setSaved] = useState<string | null>(null)

  useEffect(() => {
    if (days === "keep" && !user.manualGrant?.until) {
      setDays("0")
    }
  }, [days, user.manualGrant?.until])

  const save = async () => {
    setSaved(null)
    const effectiveDays =
      plan === "free" ? "0" : days === "keep" && !user.manualGrant?.until ? "0" : days
    await action.mutateAsync({
      path: `/user/${encodeURIComponent(user.username)}/manual-access`,
      body:
        effectiveDays === "keep"
          ? { plan, until: user.manualGrant?.until }
          : { plan, days: Number(effectiveDays) },
    })
    setSaved("Manual access saved.")
  }

  return (
    <Card title="Manual access" hint="Give temporary or ongoing access while Ko-fi handles billing.">
      {user.billing && (
        <Info
          label="Ko-fi membership"
          value={`${PLAN_LABEL[user.billing.plan]} · ${user.billing.status === "active" ? "Active" : "Ended"}`}
        />
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-[12px]">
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
            className="h-9 text-[13px]"
          />
        </label>
        <label className="grid gap-1.5 text-[12px]">
          <span className="text-muted-foreground">For</span>
          <AdminSelect
            value={days}
            onValueChange={setDays}
            disabled={plan === "free"}
            aria-label="Access duration"
            options={[
              ...(user.manualGrant?.until ? [{ value: "keep", label: "Keep current end date" }] : []),
              { value: "0", label: "Until changed" },
              { value: "7", label: "7 days" },
              { value: "30", label: "30 days" },
              { value: "90", label: "90 days" },
              { value: "365", label: "1 year" },
            ]}
            className="h-9 text-[13px]"
          />
        </label>
      </div>
      {user.planUntil && planOf(user) !== "free" && (
        <p className="text-muted-foreground mt-2 text-xs">
          Current plan ends {formatDate(user.planUntil)}.
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <AdminConfirm
          title="Change manual access?"
          description={
            <p>
              {plan === "free"
                ? `Remove manual access from @${user.username}.`
                : `Grant ${PLAN_LABEL[plan]} access to @${user.username}.`}
            </p>
          }
          confirmLabel="Save access"
          requireText={user.username}
          onConfirm={save}
        >
          <Button size="sm" className="h-8 rounded-full px-3 max-md:min-h-11 pointer-coarse:min-h-11">
            Save access
          </Button>
        </AdminConfirm>
        {saved && (
          <span className="text-muted-foreground text-xs">{saved}</span>
        )}
        {action.isError && (
          <span className="text-destructive text-xs">
            {action.error.message}
          </span>
        )}
      </div>
    </Card>
  )
}

function AllowanceForm({ user }: { user: AdminUser }) {
  const action = useAdminAction()
  const [daily, setDaily] = useState(
    user.limitDaily === null || user.limitDaily === undefined
      ? ""
      : String(user.limitDaily)
  )
  const [weekly, setWeekly] = useState(
    user.limitWeekly === null || user.limitWeekly === undefined
      ? ""
      : String(user.limitWeekly)
  )
  const [imageDaily, setImageDaily] = useState(
    user.limitImageDaily === null || user.limitImageDaily === undefined
      ? ""
      : String(user.limitImageDaily)
  )
  const [imageWeekly, setImageWeekly] = useState(
    user.limitImageWeekly === null || user.limitImageWeekly === undefined
      ? ""
      : String(user.limitImageWeekly)
  )
  const [saved, setSaved] = useState<string | null>(null)

  const save = async () => {
    setSaved(null)
    try {
      await action.mutateAsync({
        path: `/user/${encodeURIComponent(user.username)}/limits`,
        body: {
          daily: daily === "" ? "" : Number(daily),
          weekly: weekly === "" ? "" : Number(weekly),
          imageDaily: imageDaily === "" ? "" : Number(imageDaily),
          imageWeekly: imageWeekly === "" ? "" : Number(imageWeekly),
        },
      })
      setSaved("Allowances saved.")
    } catch {
      // The action error is rendered below.
    }
  }

  const field = (
    label: string,
    value: string,
    set: (value: string) => void,
    placeholder: string
  ) => (
    <label className="grid gap-1.5 text-[12px]">
      <span className="text-muted-foreground">{label}</span>
      <Input
        type="number"
        min="0"
        step="0.01"
        value={value}
        onChange={(event) => set(event.target.value)}
        placeholder={placeholder}
        className="h-9 text-[13px]"
      />
    </label>
  )

  return (
    <Card
      title="Allowances"
      hint="Override this person's plan limits. Leave a field empty to use the plan default."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {field("Chat per day ($)", daily, setDaily, "Plan default")}
        {field("Chat per week ($)", weekly, setWeekly, "Plan default")}
        {field("Images per day", imageDaily, setImageDaily, "Plan default")}
        {field("Images per week", imageWeekly, setImageWeekly, "Plan default")}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          className="h-8 rounded-full px-3 max-md:min-h-11 pointer-coarse:min-h-11"
          onClick={save}
          disabled={action.isPending}
        >
          {action.isPending && <Loader2 className="size-3.5 animate-spin" />}
          Save allowances
        </Button>
        {saved && (
          <span className="text-muted-foreground text-xs">{saved}</span>
        )}
        {action.isError && (
          <span className="text-destructive text-xs">
            {action.error.message}
          </span>
        )}
      </div>
    </Card>
  )
}

function BankedResetsCard({ user }: { user: AdminUser }) {
  const { can } = useAdminPermissions()
  const action = useAdminAction()
  const [quantity, setQuantity] = useState("")
  const [status, setStatus] = useState("")
  const operation = useRef<{ amount: number; request_id: string } | null>(null)
  const amount = Number(quantity)
  const valid =
    Number.isSafeInteger(amount) && amount !== 0 && Math.abs(amount) <= 10_000
  const label = amount < 0 ? "Deduct" : "Grant"
  const change = `${Math.abs(amount).toLocaleString()} reset${Math.abs(amount) === 1 ? "" : "s"}`

  const apply = async () => {
    if (!valid) return
    if (operation.current?.amount !== amount) {
      operation.current = { amount, request_id: crypto.randomUUID() }
    }
    await action.mutateAsync({
      path: `/users/${encodeURIComponent(user.username)}/banked-resets`,
      body: operation.current,
    })
    operation.current = null
    setQuantity("")
    setStatus(`${amount < 0 ? "Deducted" : "Granted"} ${change}.`)
  }

  return (
    <Card title="Banked resets">
      <Info label="Available" value={formatNumber(user.banked_resets_count)} />
      <Info
        label="Last usage reset"
        value={user.last_usage_reset_at === null ? "Never" : formatDateTime(user.last_usage_reset_at)}
      />
      {can("accounts.manage") && (
        <div className="mt-3">
          <label htmlFor="banked-reset-adjustment" className="text-muted-foreground text-xs">
            Add or deduct resets
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <Input
              id="banked-reset-adjustment"
              type="number"
              min={-10000}
              max={10000}
              step={1}
              value={quantity}
              onChange={(event) => {
                setQuantity(event.target.value)
                setStatus("")
              }}
              placeholder="e.g. 3 or -1"
              className="h-9 min-w-0 flex-1"
            />
            <AdminConfirm
              title={`${label} ${change}?`}
              description={`This adjusts the banked reset balance for @${user.username}.`}
              confirmLabel={label}
              onConfirm={apply}
            >
              <Button size="sm" variant="outline" disabled={!valid} className="h-9 rounded-full max-md:min-h-11 pointer-coarse:min-h-11">
                {label} resets
              </Button>
            </AdminConfirm>
          </div>
          <span role="status" className="text-muted-foreground text-xs">{status}</span>
        </div>
      )}
    </Card>
  )
}

function AccessCard({ user }: { user: AdminUser }) {
  const action = useAdminAction()
  const [reason, setReason] = useState("")
  const [hours, setHours] = useState("24")
  const [message, setMessage] = useState<string | null>(null)
  const suspended = isSuspended(user)

  const suspend = async () => {
    await action.mutateAsync({
      path: `/user/${encodeURIComponent(user.username)}/suspend`,
      body: { on: true, hours: Number(hours), reason },
    })
    setMessage("Account suspended.")
  }

  const restore = async () => {
    try {
      await action.mutateAsync({
        path: `/user/${encodeURIComponent(user.username)}/suspend`,
        body: { on: false },
      })
      setMessage("Suspension lifted.")
    } catch {
      // The action error is rendered below.
    }
  }

  const signOut = async () => {
    await action.mutateAsync({
      path: `/user/${encodeURIComponent(user.username)}/signout`,
      body: { confirmation: user.username },
    })
    setMessage("Signed out on all devices.")
  }

  const resetUsage = async () => {
    await action.mutateAsync({
      path: "/usage/reset-user",
      body: {
        request_id: crypto.randomUUID(),
        user_id: user.username,
      },
    })
    setMessage("Today's and this week's usage reset.")
  }

  return (
    <Card
      title="Account access"
      hint="Sensitive actions require the username for confirmation."
    >
      {suspended ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-destructive inline-flex items-center gap-1.5 text-[12px]">
            <Ban className="size-3.5" strokeWidth={1.8} />
            Suspended
            {user.suspendedUntil &&
              ` until ${formatDateTime(user.suspendedUntil)}`}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-full px-3 max-md:min-h-11 pointer-coarse:min-h-11"
            onClick={restore}
            disabled={action.isPending}
          >
            {action.isPending && <Loader2 className="size-3.5 animate-spin" />}
            Lift suspension
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <label className="grid gap-1.5 text-[12px]">
            <span className="text-muted-foreground">Suspend for</span>
            <AdminSelect
              value={hours}
              onValueChange={setHours}
              options={[
                { value: "1", label: "1 hour" },
                { value: "6", label: "6 hours" },
                { value: "24", label: "1 day" },
                { value: "72", label: "3 days" },
                { value: "168", label: "7 days" },
                { value: "720", label: "30 days" },
                { value: "0", label: "No end date" },
              ]}
              className="h-9 text-[13px]"
            />
          </label>
          <label className="grid gap-1.5 text-[12px]">
            <span className="text-muted-foreground">Reason (optional)</span>
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={200}
              placeholder="Shown to them"
              className="h-9 text-[13px]"
            />
          </label>
          <div className="flex items-end">
            <AdminConfirm
              title="Suspend this account?"
              description={
                <p>
                  <strong>@{user.username}</strong> will be signed out and
                  unable to chat until the suspension ends.
                </p>
              }
              confirmLabel="Suspend account"
              destructive
              requireText={user.username}
              onConfirm={suspend}
            >
              <Button
                size="sm"
                variant="destructive"
                className="h-9 rounded-full px-3"
              >
                Suspend
              </Button>
            </AdminConfirm>
          </div>
        </div>
      )}

      <div className="border-border/40 mt-4 flex flex-wrap gap-2 border-t pt-4">
        <AdminConfirm
          title="Sign out every device?"
          description={
            <p>
              Every active session for <strong>@{user.username}</strong> will be
              revoked. They can sign back in.
            </p>
          }
          confirmLabel="Sign out"
          requireText={user.username}
          onConfirm={signOut}
        >
          <Button size="sm" variant="outline" className="h-8 rounded-full px-3 max-md:min-h-11 pointer-coarse:min-h-11">
            <KeyRound className="size-3.5" strokeWidth={1.8} />
            Sign out devices
          </Button>
        </AdminConfirm>
        <AdminConfirm
          title="Reset today's usage?"
          description={
            <p>
              Restore today&apos;s and this week&apos;s chat, voice and image
              allowances for <strong>@{user.username}</strong>. This does not
              refund provider charges.
            </p>
          }
          confirmLabel="Reset usage"
          requireText={user.username}
          onConfirm={resetUsage}
        >
          <Button size="sm" variant="outline" className="h-8 rounded-full px-3 max-md:min-h-11 pointer-coarse:min-h-11">
            <RotateCcw className="size-3.5" strokeWidth={1.8} />
            Reset usage
          </Button>
        </AdminConfirm>
      </div>
      {message && (
        <p className="text-muted-foreground mt-2 text-xs">{message}</p>
      )}
      {action.isError && (
        <p className="text-destructive mt-2 text-xs">
          {action.error.message}
        </p>
      )}
    </Card>
  )
}

function SupportCard({ user }: { user: AdminUser }) {
  const action = useAdminAction()
  const router = useRouter()
  const [warning, setWarning] = useState("")
  const [note, setNote] = useState(user.note ?? "")
  const [rename, setRename] = useState(user.username)
  const [password, setPassword] = useState("")
  const [message, setMessage] = useState<string | null>(null)
  const warnings = user.warnings ?? []
  const lockedUntil = toMs(user.lockedUntil)
  const locked =
    // eslint-disable-next-line react-hooks/purity -- lock status is intentionally evaluated at render time
    lockedUntil !== null && lockedUntil > Date.now()

  const run = async (path: string, body: unknown, done: string) => {
    setMessage(null)
    try {
      await action.mutateAsync({ path, body })
      setMessage(done)
      return true
    } catch {
      // The action error is rendered below.
      return false
    }
  }

  const encoded = encodeURIComponent(user.username)
  const remove = async () => {
    await action.mutateAsync({
      path: `/user/${encoded}/delete`,
      body: { confirmation: user.username },
    })
    router.replace("/admin/users")
    router.refresh()
  }

  const renameAccount = async () => {
    const next = rename.trim().toLowerCase()
    await action.mutateAsync({
      path: `/user/${encoded}/rename`,
      body: { username: next },
    })
    router.replace(`/admin/users/${encodeURIComponent(next)}`)
    router.refresh()
  }

  return (
    <Card
      title="Support and safety"
      hint="Warnings, private notes, account recovery and the irreversible delete."
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium">
            <TriangleAlert className="size-3.5" strokeWidth={1.8} />
            Warnings
          </p>
          {warnings.length > 0 ? (
            <ul className="text-muted-foreground space-y-1 text-xs leading-4">
              {warnings.slice(-4).map((entry, index) => (
                <li key={entry.id || index}>
                  {entry.reason || "Warning"}
                  {entry.at ? ` · ${formatDate(entry.at)}` : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-xs">
              No warnings on this account.
            </p>
          )}
          <div className="flex gap-2">
            <Input
              value={warning}
              onChange={(event) => setWarning(event.target.value)}
              maxLength={240}
              placeholder="Reason shown to them"
              aria-label="Warning reason"
              className="h-8 pointer-coarse:min-h-11 text-xs pointer-coarse:text-base"
              disabled={action.isPending}
            />
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-full px-3 text-xs max-md:min-h-11 pointer-coarse:min-h-11"
              disabled={!warning.trim() || action.isPending}
              onClick={() =>
                run(
                  `/user/${encoded}/warn`,
                  { reason: warning.trim() },
                  "Warning sent."
                ).then((ok) => ok && setWarning(""))
              }
            >
              Warn
            </Button>
            {warnings.length > 0 && (
              <AdminConfirm
                title="Clear every warning?"
                description={<p>Every warning on this account is removed.</p>}
                confirmLabel="Clear warnings"
                onConfirm={() =>
                  run(
                    `/user/${encoded}/clearwarn`,
                    {},
                    "Warnings cleared."
                  )
                }
              >
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 rounded-full px-2 text-xs max-md:min-h-11 pointer-coarse:min-h-11"
                  disabled={action.isPending}
                >
                  Clear
                </Button>
              </AdminConfirm>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium">
            <StickyNote className="size-3.5" strokeWidth={1.8} />
            Private note
          </p>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Only visible in the console"
            aria-label="Private note"
            className="border-input bg-background focus-visible:ring-ring w-full resize-y rounded-lg border px-2.5 py-1.5 text-xs outline-none focus-visible:ring-[3px]"
            disabled={action.isPending}
          />
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-full px-3 text-xs max-md:min-h-11 pointer-coarse:min-h-11"
            disabled={action.isPending}
            onClick={() =>
              run(
                `/user/${encoded}/note`,
                { note },
                note.trim() ? "Note saved." : "Note cleared."
              )
            }
          >
            Save note
          </Button>
        </div>

        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium">
            <UserRoundPen className="size-3.5" strokeWidth={1.8} />
            Rename account
          </p>
          <div className="flex gap-2">
            <Input
              value={rename}
              onChange={(event) => setRename(event.target.value)}
              maxLength={24}
              aria-label="New username"
              className="h-8 pointer-coarse:min-h-11 text-xs pointer-coarse:text-base"
              disabled={action.isPending}
            />
            <AdminConfirm
              title="Rename this account?"
              description={
                <p>
                  <strong>@{user.username}</strong> becomes @
                  {rename.trim().toLowerCase()}. They are signed out and must
                  use the new name.
                </p>
              }
              confirmLabel="Rename"
              requireText={user.username}
              onConfirm={renameAccount}
            >
              <Button
                size="sm"
                variant="outline"
                className="h-8 rounded-full px-3 text-xs max-md:min-h-11 pointer-coarse:min-h-11"
                disabled={
                  action.isPending ||
                  !rename.trim() ||
                  rename.trim().toLowerCase() === user.username
                }
              >
                Rename
              </Button>
            </AdminConfirm>
          </div>
        </div>

        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium">
            <KeyRound className="size-3.5" strokeWidth={1.8} />
            Set a password
          </p>
          <div className="flex gap-2">
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              placeholder="8–128 characters"
              aria-label="New password"
              className="h-8 pointer-coarse:min-h-11 text-xs pointer-coarse:text-base"
              disabled={action.isPending}
            />
            <AdminConfirm
              title="Replace the password?"
              description={
                <p>
                  The password for <strong>@{user.username}</strong> changes
                  now. Every session is signed out.
                </p>
              }
              confirmLabel="Set password"
              requireText={user.username}
              onConfirm={() =>
                run(
                  `/user/${encoded}/password`,
                  { confirmation: user.username, password },
                  "Password updated."
                ).then((ok) => ok && setPassword(""))
              }
            >
              <Button
                size="sm"
                variant="outline"
                className="h-8 rounded-full px-3 text-xs max-md:min-h-11 pointer-coarse:min-h-11"
                disabled={action.isPending || password.length < 8}
              >
                Set
              </Button>
            </AdminConfirm>
          </div>
        </div>
      </div>

      <div className="border-border/40 mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
        <AdminConfirm
          title="Clear the sign-in lockout?"
          description="They can try their password again immediately."
          confirmLabel="Unlock"
          onConfirm={() =>
            run(`/user/${encoded}/unlock`, {}, "Sign-in lockout cleared.")
          }
        >
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-full px-3 text-xs max-md:min-h-11 pointer-coarse:min-h-11"
            disabled={action.isPending}
          >
            <Unlock className="size-3.5" strokeWidth={1.8} />
            Unlock sign-in
            {locked ? ` until ${formatDateTime(user.lockedUntil)}` : ""}
          </Button>
        </AdminConfirm>
        <AdminConfirm
          title={`Delete @${user.username} permanently?`}
          description={
            <p>
              The account, chats, images and sign-in records are removed. This
              cannot be undone.
            </p>
          }
          confirmLabel="Delete account"
          destructive
          requireText={user.username}
          onConfirm={remove}
        >
          <Button
            size="sm"
            variant="destructive"
            className="ml-auto h-8 rounded-full px-3 text-xs max-md:min-h-11 pointer-coarse:min-h-11"
            disabled={action.isPending}
          >
            <Trash2 className="size-3.5" strokeWidth={1.8} />
            Delete account
          </Button>
        </AdminConfirm>
      </div>
      {message && (
        <p className="text-muted-foreground mt-2 text-xs">{message}</p>
      )}
      {action.isError && (
        <p className="text-destructive mt-2 text-xs">
          {action.error.message}
        </p>
      )}
    </Card>
  )
}

export default function AccountPage() {
  const { username } = useParams<{ username: string }>()
  const { can } = useAdminPermissions()
  const allowed = can("accounts.view")
  const user = useAdminUser(username, allowed)

  if (!allowed) {
    return (
      <SectionLocked
        title="Account"
        detail="Ask the owner to add Accounts to your admin access."
      />
    )
  }
  if (user.isPending) {
    return <AdminSkeleton rows={4} />
  }
  if (user.isError || !user.data) {
    return (
      <div className="space-y-4">
        <Link
          href="/admin/users"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs"
        >
          <ArrowLeft className="size-3.5" strokeWidth={1.8} />
          Accounts
        </Link>
        <AdminQueryError error={user.error} onRetry={() => user.refetch()} />
      </div>
    )
  }

  const account = user.data
  const currentPlan = planOf(account)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar user={account} size="lg" />
          <div className="min-w-0">
            <Link
              href="/admin/users"
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
            >
              <ArrowLeft className="size-3" strokeWidth={1.8} />
              Accounts
            </Link>
            <h1 className="truncate text-xl font-semibold tracking-tight">
              {displayName(account)}
            </h1>
            <p className="text-muted-foreground truncate text-xs">
              @{account.username}
              {account.email ? ` · ${account.email}` : " · No email"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="border-border/60 text-muted-foreground inline-flex h-6 items-center rounded-full border px-2.5 text-xs">
            {PLAN_LABEL[currentPlan]}
          </span>
          <span
            className={cn(
              "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs",
              isSuspended(account)
                ? "border-destructive/30 text-destructive"
                : "border-border/60 text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                isSuspended(account) ? "bg-destructive" : "bg-success"
              )}
            />
            {isSuspended(account) ? "Suspended" : "Active"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[
          ["Requests", formatNumber(account.requests)],
          ["Tokens", formatNumber((account.tin ?? 0) + (account.tout ?? 0))],
          ["Spend all time", formatMoney(account.cost)],
          ["Banked resets", formatNumber(account.banked_resets_count)],
        ].map(([label, value]) => (
          <div
            key={label}
            className="border-border/60 bg-card rounded-lg border p-3"
          >
            <p className="text-muted-foreground text-xs tracking-[0.06em] uppercase">
              {label}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <AdminAccessCard user={account} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Card title="Account">
          <Info label="Joined" value={formatDate(account.created)} />
          <Info label="Last seen" value={formatAgo(account.lastSeen)} />
          <Info
            label="Last used"
            value={
              account.lastClient === "web"
                ? "Website"
                : account.lastClient === "app"
                  ? "Android app"
                  : "Unknown"
            }
          />
          <Info label="Country" value={account.country || "Unknown"} />
          <Info
            label="Sign-in"
            value={providerList(account.providers).join(", ") || "Password"}
          />
          <Info
            label="Last model"
            value={(account.model || "None").replace("cloudflare/@cf/", "")}
          />
          <Info
            label="Requests"
            value={`${formatNumber(account.requests)} · ${formatNumber(
              account.chats
            )} chats · ${formatNumber(account.voice)} voice`}
          />
          <Info
            label="Spend"
            value={`${formatMoney(account.spend?.day)} today · ${formatMoney(
              account.spend?.week
            )} this week`}
          />
        </Card>

        <div className="space-y-4">
          {can("accounts.manage") && (
            <>
              <PlanForm key={account.username} user={account} />
              <AllowanceForm key={account.username} user={account} />
            </>
          )}
          <BankedResetsCard key={account.username} user={account} />
        </div>
      </div>

      {can("accounts.manage") && (
        <AccessCard key={account.username} user={account} />
      )}

      {can("accounts.manage") && (
        <SupportCard key={account.username} user={account} />
      )}

      <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <ShieldCheck className="size-3.5" strokeWidth={1.8} />
        Changes are written to the owner API and audit log.
      </p>
    </div>
  )
}
