"use client"

import { AdminConfirm } from "@/app/admin/admin-confirm"
import { useAdminPermissions } from "@/app/admin/admin-permissions"
import { Chip } from "@/app/admin/admin-ui"
import { useAdminAccessMutation, useAdminGrant } from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  isAdminPermission,
  PERMISSION_GROUPS,
  type AdminPermission,
} from "@/lib/admin/permissions"
import type { AdminUser } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { Loader2, ShieldCheck, UserRoundCog } from "lucide-react"
import { useState } from "react"

function addDependency(
  current: Set<AdminPermission>,
  key: AdminPermission,
  checked: boolean
) {
  const next = new Set(current)
  if (checked) {
    next.add(key)
    if (key === "accounts.manage") next.add("accounts.view")
    if (key === "models.manage") next.add("models.view")
    if (key === "controls.manage") next.add("controls.view")
  } else {
    next.delete(key)
    if (key === "accounts.view") next.delete("accounts.manage")
    if (key === "models.view") next.delete("models.manage")
    if (key === "controls.view") next.delete("controls.manage")
  }
  return next
}

export function AdminAccessCard({ user }: { user: AdminUser }) {
  const { isOwner } = useAdminPermissions()
  const accountId = user.created ? String(user.created) : ""
  const grant = useAdminGrant(accountId, isOwner && Boolean(accountId))
  const mutation = useAdminAccessMutation()
  const [draft, setDraft] = useState<Set<AdminPermission> | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const existing = grant.data?.admin ?? null
  const targetIsOwner = grant.data?.owner === true
  const selected =
    draft ?? new Set((existing?.permissions ?? []).filter(isAdminPermission))
  const open = Boolean(existing) || draft !== null

  if (!isOwner) return null

  const save = async () => {
    setMessage(null)
    setError(null)
    try {
      if (existing) {
        await mutation.mutateAsync({
          path: `/admins?id=${encodeURIComponent(accountId)}`,
          method: "PUT",
          body: { permissions: [...selected] },
        })
        setMessage("Access saved.")
        setDraft(null)
      } else {
        await mutation.mutateAsync({
          path: "/admins",
          method: "POST",
          body: {
            accountId,
            username: user.username,
            permissions: [...selected],
          },
        })
        setMessage(
          "Admin access granted. They set up an authenticator on their first visit."
        )
        setDraft(null)
      }
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Access couldn’t be saved."
      )
    }
  }

  const revoke = async () => {
    setMessage(null)
    setError(null)
    try {
      await mutation.mutateAsync({
        path: `/admins?id=${encodeURIComponent(accountId)}`,
        method: "DELETE",
      })
      setMessage("Admin access removed.")
      setDraft(null)
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Access couldn’t be removed."
      )
    }
  }

  const busy = grant.isPending || mutation.isPending

  return (
    <section className="border-border/60 bg-card rounded-lg border p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="bg-accent text-foreground grid size-8 pointer-coarse:size-11 shrink-0 place-items-center rounded-full">
            <UserRoundCog className="size-4" strokeWidth={1.8} />
          </span>
          <div>
            <h2 className="text-[13px] font-semibold tracking-tight">
              Admin access
            </h2>
            <p className="text-muted-foreground mt-0.5 text-xs leading-4">
              Choose exactly which parts of the console @{user.username} can
              open.
            </p>
          </div>
        </div>
        {targetIsOwner ? (
          <Chip tone="success">
            <ShieldCheck className="size-3" strokeWidth={2} />
            Owner
          </Chip>
        ) : existing ? (
          <Chip>Admin</Chip>
        ) : (
          <Chip>No access</Chip>
        )}
      </div>

      {targetIsOwner ? (
        <p className="text-muted-foreground border-border/50 mt-3 border-t pt-2.5 text-xs leading-4">
          This account is the configured owner. It always has full access and
          can’t be reduced from the dashboard.
        </p>
      ) : !accountId ? (
        <p className="text-destructive mt-3 text-xs leading-4">
          The owner API didn’t return an immutable account ID, so access can’t
          be granted safely.
        </p>
      ) : grant.isPending ? (
        <div className="mt-3 space-y-2" aria-busy="true">
          <div className="bg-muted/40 h-8 pointer-coarse:min-h-11 animate-pulse rounded-md" />
          <div className="bg-muted/40 h-8 pointer-coarse:min-h-11 animate-pulse rounded-md" />
        </div>
      ) : grant.isError ? (
        <div className="mt-3 flex items-center gap-2">
          <p className="text-destructive min-w-0 flex-1 text-xs">
            {grant.error.message}
          </p>
          <Button
            size="sm"
            variant="outline"
            className="h-7 pointer-coarse:min-h-11 rounded-full px-2 text-xs"
            onClick={() => grant.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : open ? (
        <div className="mt-3">
          <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
            {PERMISSION_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="text-muted-foreground text-xs font-medium tracking-[0.09em] uppercase">
                  {group.label}
                </p>
                <div className="mt-1 space-y-1.5">
                  {group.items.map((item) => {
                    const manageKey =
                      item.key === "accounts.manage" ||
                      item.key === "models.manage" ||
                      item.key === "controls.manage"
                    const checked = selected.has(item.key)
                    return (
                      <label
                        key={item.key}
                        className={cn(
                          "flex cursor-pointer items-start gap-2 rounded-md px-1.5 py-1 text-xs leading-4 transition-colors",
                          checked && "bg-selected"
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(value) =>
                            setDraft(
                              addDependency(selected, item.key, value === true)
                            )
                          }
                          disabled={busy}
                          className="mt-0.5"
                        />
                        <span className="min-w-0">
                          <span className="block font-medium">
                            {item.label}
                            {manageKey && (
                              <span className="text-muted-foreground ml-1 font-normal">
                                · includes view
                              </span>
                            )}
                          </span>
                          <span className="text-muted-foreground block">
                            {item.hint}
                          </span>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="border-border/50 mt-3 flex flex-wrap items-center gap-2 border-t pt-2.5">
            <Button
              size="sm"
              className="h-8 rounded-full px-3 text-xs max-md:min-h-11 pointer-coarse:min-h-11"
              onClick={save}
              disabled={busy || selected.size === 0}
            >
              {mutation.isPending && (
                <Loader2 className="size-3.5 animate-spin" />
              )}
              {existing ? "Save access" : "Grant access"}
            </Button>
            {existing && (
              <AdminConfirm
                title="Remove admin access?"
                description={
                  <p>
                    @{user.username} will lose the console immediately and every
                    open admin session will be revoked.
                  </p>
                }
                confirmLabel="Remove access"
                destructive
                onConfirm={revoke}
              >
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground hover:text-destructive h-8 rounded-full px-3 text-xs max-md:min-h-11 pointer-coarse:min-h-11"
                  disabled={busy}
                >
                  Remove access
                </Button>
              </AdminConfirm>
            )}
            {!existing && (
              <Button
                size="sm"
                variant="ghost"
                className="text-muted-foreground h-8 rounded-full px-3 text-xs max-md:min-h-11 pointer-coarse:min-h-11"
                onClick={() => {
                  setDraft(null)
                  setMessage(null)
                  setError(null)
                }}
                disabled={busy}
              >
                Cancel
              </Button>
            )}
            <span className="text-muted-foreground text-xs">
              {selected.size} permission{selected.size === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            className="h-8 rounded-full px-3 text-xs max-md:min-h-11 pointer-coarse:min-h-11"
            onClick={() => {
              setDraft(new Set(["overview.view"]))
              setMessage(null)
              setError(null)
            }}
          >
            <ShieldCheck className="size-3.5" strokeWidth={1.8} />
            Give admin access
          </Button>
          <span className="text-muted-foreground text-xs">
            MFA is required on their first sign-in.
          </span>
        </div>
      )}

      {message && (
        <p className="text-muted-foreground mt-2 text-xs">{message}</p>
      )}
      {error && <p className="text-destructive mt-2 text-xs">{error}</p>}
      {accountId && !targetIsOwner && (
        <p className="text-muted-foreground mt-2 font-mono text-[11px] leading-4">
          Account ID {accountId}
        </p>
      )}
    </section>
  )
}
