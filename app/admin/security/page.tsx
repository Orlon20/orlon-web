"use client"

import { AdminConfirm } from "@/app/admin/admin-confirm"
import { AdminQueryError, AdminSkeleton } from "@/app/admin/admin-state"
import { Chip, PageHead, Panel } from "@/app/admin/admin-ui"
import { useAdminSecurityStatus } from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import { adminFetch } from "@/lib/admin/client"
import { formatDateTime, initialsOf } from "@/lib/admin/format"
import { copyText } from "@/lib/clipboard"
import { cn } from "@/lib/utils"
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Smartphone,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="border-border/40 flex items-baseline justify-between gap-3 border-b py-1.5 text-[11px] last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-right font-medium">{value}</span>
    </div>
  )
}

export default function SecurityPage() {
  const router = useRouter()
  const status = useAdminSecurityStatus()
  const [busy, setBusy] = useState<string | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  if (status.isPending) {
    return (
      <div className="space-y-4">
        <PageHead title="Security" description="Loading your admin security." />
        <AdminSkeleton rows={3} />
      </div>
    )
  }
  if (status.isError || !status.data) {
    return (
      <div className="space-y-4">
        <PageHead title="Security" />
        <AdminQueryError
          error={status.error}
          onRetry={() => status.refetch()}
        />
      </div>
    )
  }

  const data = status.data
  const role = data.isOwner ? "Owner" : "Admin"

  const rotate = async () => {
    setBusy("recovery")
    setError(null)
    try {
      const value = await adminFetch<{ recoveryCodes: string[] }>(
        "/auth/recovery",
        { method: "POST" }
      )
      setCodes(value.recoveryCodes)
      await status.refetch()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Recovery codes couldn’t be replaced."
      )
    } finally {
      setBusy(null)
    }
  }

  const revokeMine = async () => {
    setBusy("mine")
    setError(null)
    try {
      await adminFetch("/auth/sessions/revoke", { method: "POST" })
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Sessions couldn’t be signed out."
      )
    } finally {
      setBusy(null)
    }
  }

  const revokeAll = async () => {
    setBusy("all")
    setError(null)
    try {
      await adminFetch("/auth/sessions/revoke-all", { method: "POST" })
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Sessions couldn’t be signed out."
      )
    } finally {
      setBusy(null)
    }
  }

  const copyCodes = async () => {
    if (!codes) return
    if (!(await copyText(codes.join("\n")))) {
      setError("Couldn’t copy the codes. Select them and copy manually.")
      return
    }
    setError(null)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="space-y-4">
      <PageHead
        title="Security"
        description="Your administrator account, authenticator and live sessions."
      >
        <Chip tone="success">
          <ShieldCheck className="size-3" strokeWidth={2} />
          MFA on
        </Chip>
        <Chip>{role}</Chip>
      </PageHead>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Account" hint="Verified through Orlon">
          <div className="flex items-center gap-3">
            <span className="bg-foreground text-background grid size-10 shrink-0 place-items-center rounded-full text-[12px] font-semibold">
              {initialsOf(data.user.name || data.user.username)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[12px] font-medium">
                {data.user.name || `@${data.user.username}`}
              </p>
              <p className="text-muted-foreground truncate text-[10px]">
                @{data.user.username}
                {data.user.email ? ` · ${data.user.email}` : ""}
              </p>
            </div>
          </div>
          <div className="mt-3">
            <Info label="Role" value={role} />
            <Info
              label="Account ID"
              value={<span className="font-mono">{data.user.created}</span>}
            />
            <Info
              label="Access"
              value={
                data.isOwner
                  ? "Full console"
                  : `${data.permissions.length} permissions`
              }
            />
          </div>
        </Panel>

        <Panel
          title="Authenticator"
          hint={
            data.mfaSource === "account"
              ? "Uses your Orlon account authenticator"
              : "Required for every sign-in"
          }
        >
          <div className="flex items-start gap-2.5">
            <span className="bg-accent text-foreground grid size-8 shrink-0 place-items-center rounded-full">
              <Smartphone className="size-4" strokeWidth={1.8} />
            </span>
            <div>
              <p className="text-[11px] font-medium">Authenticator app</p>
              <p className="text-muted-foreground mt-0.5 text-[10px] leading-4">
                {data.mfaEnrolledAt
                  ? data.mfaSource === "account"
                    ? `Enabled ${formatDateTime(data.mfaEnrolledAt)} with your Orlon account.`
                    : `Enabled ${formatDateTime(data.mfaEnrolledAt)}.`
                  : "Not enabled yet."}
              </p>
            </div>
          </div>
          <div className="mt-3">
            <Info
              label="Recovery codes"
              value={`${data.recoveryRemaining} remaining`}
            />
            <Info label="Last check" value={formatDateTime(data.mfaAt)} />
          </div>
          {data.mfaSource === "account" ? (
            <p className="text-muted-foreground mt-3 text-[10px] leading-4">
              Recovery codes are managed with your Orlon account two-factor
              settings.
            </p>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="mt-3 h-8 rounded-full px-3 text-[10px]"
              onClick={rotate}
              disabled={busy !== null}
            >
              {busy === "recovery" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RotateCcw className="size-3.5" strokeWidth={1.8} />
              )}
              Replace recovery codes
            </Button>
          )}
        </Panel>

        <Panel title="Session" hint="This browser">
          <div>
            <Info
              label="Expires"
              value={formatDateTime(data.sessionExpiresAt)}
            />
            <Info label="Last MFA" value={formatDateTime(data.mfaAt)} />
            <Info
              label="Sign-in"
              value={
                <span className="inline-flex items-center gap-1">
                  <KeyRound className="size-3" strokeWidth={1.8} /> Orlon
                  account
                </span>
              }
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <AdminConfirm
              title="Sign out this account everywhere?"
              description={
                <p>
                  Every open admin console for @{data.user.username} will be
                  signed out, including this one. Your Orlon account stays
                  signed in.
                </p>
              }
              confirmLabel="Sign out"
              onConfirm={revokeMine}
            >
              <Button
                size="sm"
                variant="outline"
                className="h-8 rounded-full px-2.5 text-[10px]"
                disabled={busy !== null}
              >
                {busy === "mine" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <LogOut className="size-3.5" strokeWidth={1.8} />
                )}
                Sign out everywhere
              </Button>
            </AdminConfirm>
            {data.isOwner && (
              <AdminConfirm
                title="Sign out every administrator?"
                description={
                  <p>
                    Every admin console session on this deployment ends
                    immediately. Administrators can verify again with their
                    authenticator.
                  </p>
                }
                confirmLabel="Sign out everyone"
                destructive
                onConfirm={revokeAll}
              >
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground hover:text-destructive h-8 rounded-full px-2.5 text-[10px]"
                  disabled={busy !== null}
                >
                  {busy === "all" && (
                    <Loader2 className="size-3.5 animate-spin" />
                  )}
                  All admins
                </Button>
              </AdminConfirm>
            )}
          </div>
        </Panel>
      </div>

      {codes && (
        <Panel
          title="New recovery codes"
          hint="Shown once. Keep them somewhere safe."
          action={
            <Button
              size="sm"
              variant="outline"
              className="h-7 rounded-full px-2.5 text-[10px]"
              onClick={copyCodes}
            >
              {copied ? (
                <Check className="size-3" strokeWidth={2} />
              ) : (
                <Copy className="size-3" strokeWidth={1.8} />
              )}
              Copy all
            </Button>
          }
        >
          <div className="border-border/50 bg-muted/30 grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-md border p-3 font-mono text-[10px] sm:grid-cols-3">
            {codes.map((code) => (
              <span key={code}>{code}</span>
            ))}
          </div>
          <p className="text-muted-foreground mt-2 text-[9px]">
            The previous codes stopped working when these were created.
          </p>
        </Panel>
      )}

      {error && (
        <p className="text-destructive text-[10px]" role="alert">
          {error}
        </p>
      )}

      <p
        className={cn(
          "text-muted-foreground text-[9px] leading-4",
          "flex items-center gap-1.5"
        )}
      >
        <ShieldCheck className="size-3 shrink-0" strokeWidth={1.8} />A recent
        authenticator code is required for sensitive changes. Sessions expire
        after 8 hours or 30 minutes without activity.
      </p>
    </div>
  )
}
