"use client"

import { AdminConfirm } from "@/app/admin/admin-confirm"
import { useAdminPermissions } from "@/app/admin/admin-permissions"
import { AdminQueryError, AdminSkeleton } from "@/app/admin/admin-state"
import { Chip, PageHead, Panel, SectionLocked } from "@/app/admin/admin-ui"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { adminFetch } from "@/lib/admin/client"
import { cn } from "@/lib/utils"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Eye, EyeOff, KeyRound, Loader2, X } from "lucide-react"
import { useId, useState } from "react"

type PlatformKey = {
  name: string
  label: string
  use: string
  source: "dashboard" | "cloudflare" | "missing"
  lastFour: string | null
  changedAt: number | null
  unreadable: boolean
}
type KeyList = { keys: PlatformKey[]; refreshSeconds: number }
type Account = {
  keyLimit: number | null
  keyUsage: number | null
  keyRemaining: number | null
  balance: number | null
  freeTier: boolean
}
type CheckResult = { ok: boolean; detail: string; account?: Account }

const KEYS_QUERY = ["admin", "platform-keys"]
const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" })
const when = (at: number) =>
  new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })

/** What a check found, in one quiet line. */
function CheckLine({ result }: { result: CheckResult }) {
  const a = result.account
  const facts = a
    ? [
        typeof a.balance === "number" && `Balance ${usd(a.balance)}`,
        typeof a.keyLimit === "number"
          ? `This key may spend ${usd(a.keyLimit)}${typeof a.keyRemaining === "number" ? `, ${usd(a.keyRemaining)} left` : ""}`
          : "No spending limit on this key",
        a.freeTier && "Free tier account",
      ].filter(Boolean)
    : []
  const low = typeof a?.keyRemaining === "number" && a.keyRemaining < 1
  return (
    <div
      role="status"
      className={cn(
        "mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-[13px] leading-5",
        result.ok ? "bg-success/8 text-foreground" : "bg-destructive/8 text-destructive"
      )}
    >
      {result.ok ? (
        <Check className="text-success mt-0.5 size-4 shrink-0" strokeWidth={2} />
      ) : (
        <X className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
      )}
      <div className="min-w-0">
        <p>{result.detail}</p>
        {facts.length > 0 && (
          <p className="text-muted-foreground tabular-nums">{facts.join(" · ")}</p>
        )}
        {low && (
          <p className="text-warning">
            This key has almost reached its own limit, so requests are refused even if the account has money.
            Raise the key’s usage limit at its provider, or save a key without one.
          </p>
        )}
      </div>
    </div>
  )
}

function KeyRow({ item }: { item: PlatformKey }) {
  const queryClient = useQueryClient()
  const inputId = useId()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState("")
  const [visible, setVisible] = useState(false)
  const [result, setResult] = useState<CheckResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const done = () => {
    void queryClient.invalidateQueries({ queryKey: KEYS_QUERY })
    void queryClient.invalidateQueries({ queryKey: ["admin", "image-model"] })
    void queryClient.invalidateQueries({ queryKey: ["admin", "models-new"] })
  }
  const check = useMutation({
    mutationFn: (candidate?: string) =>
      adminFetch<CheckResult>("/platform-keys/check", {
        method: "POST",
        body: { name: item.name, ...(candidate ? { value: candidate } : {}) },
      }),
    onSuccess: setResult,
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn’t check that key."),
  })
  const save = useMutation({
    mutationFn: () =>
      adminFetch("/platform-keys", { method: "POST", body: { name: item.name, value: value.trim() } }),
    onSuccess: () => {
      setEditing(false)
      setValue("")
      setVisible(false)
      setError(null)
      done()
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn’t save that key."),
  })

  const close = () => {
    setEditing(false)
    setValue("")
    setVisible(false)
    setError(null)
    setResult(null)
  }
  const trimmed = value.trim()
  const busy = check.isPending || save.isPending

  return (
    <li className="px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-medium">{item.label}</h3>
            {item.source === "dashboard" ? (
              <Chip tone="success">Set here</Chip>
            ) : item.source === "cloudflare" ? (
              <Chip>Cloudflare secret</Chip>
            ) : (
              <Chip tone="warning">Not set</Chip>
            )}
            {item.lastFour && (
              <span className="text-muted-foreground font-mono text-xs tabular-nums">
                •••• {item.lastFour}
              </span>
            )}
          </div>
          <p className="text-muted-foreground mt-0.5 text-[13px] leading-5">
            {item.use}
            {item.changedAt ? ` · Changed ${when(item.changedAt)}` : ""}
          </p>
          {item.unreadable && (
            <p className="text-warning mt-1 text-[13px] leading-5">
              The key saved here can’t be read any more, so the Cloudflare secret is in use. Save it again.
            </p>
          )}
        </div>
        {!editing && (
          <div className="flex shrink-0 items-center gap-1.5">
            {item.source !== "missing" && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-full px-3 pointer-coarse:min-h-11"
                disabled={busy}
                onClick={() => {
                  setError(null)
                  check.mutate(undefined)
                }}
              >
                {check.isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
                Check
              </Button>
            )}
            {item.source === "dashboard" && (
              <AdminConfirm
                title={`Revert the ${item.label} key to the server environment?`}
                description="The key saved in the dashboard is deleted. If no environment secret is configured on the server, this service stops working until a key is added."
                confirmLabel="Revert key"
                destructive
                onConfirm={() =>
                  adminFetch(`/platform-keys?name=${encodeURIComponent(item.name)}`, {
                    method: "DELETE",
                  }).then(() => {
                    setResult(null)
                    setError(null)
                    done()
                  })
                }
              >
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  className="h-8 rounded-full px-3 pointer-coarse:min-h-11"
                >
                  Revert
                </Button>
              </AdminConfirm>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              className="h-8 rounded-full px-3.5 pointer-coarse:min-h-11"
              onClick={() => {
                setEditing(true)
                setResult(null)
              }}
            >
              {item.source === "missing" ? "Add key" : "Replace"}
            </Button>
          </div>
        )}
      </div>

      {editing && (
        <form
          className="mt-3 flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (trimmed && !busy) save.mutate()
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            New {item.label} key
          </label>
          <div className="relative">
            <Input
              id={inputId}
              type={visible ? "text" : "password"}
              value={value}
              onChange={(e) => {
                setValue(e.target.value)
                setResult(null)
              }}
              placeholder={`New ${item.label} key`}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              data-1p-ignore=""
              data-lpignore="true"
              autoFocus
              className="h-10 pr-12 font-mono text-[13px] pointer-coarse:min-h-11"
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? "Hide key" : "Show key"}
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-md transition-colors pointer-coarse:size-11"
            >
              {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button type="button" variant="ghost" size="sm" className="h-8 rounded-full px-3 pointer-coarse:min-h-11" onClick={close}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-8 rounded-full px-3.5 pointer-coarse:min-h-11"
              disabled={!trimmed || busy}
              onClick={() => {
                setError(null)
                check.mutate(trimmed)
              }}
            >
              {check.isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Check first
            </Button>
            <Button type="submit" size="sm" className="h-8 rounded-full px-3.5 pointer-coarse:min-h-11" disabled={!trimmed || busy}>
              {save.isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Save key
            </Button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-destructive mt-2 text-[13px] leading-5">
          {error}
        </p>
      )}
      {result && <CheckLine result={result} />}
    </li>
  )
}

export default function PlatformKeysPage() {
  const { isOwner } = useAdminPermissions()
  const keys = useQuery({
    queryKey: KEYS_QUERY,
    queryFn: () => adminFetch<KeyList>("/platform-keys"),
    enabled: isOwner,
    retry: false,
    refetchOnWindowFocus: false,
  })

  if (!isOwner)
    return (
      <SectionLocked
        title="API keys"
        detail="Only the owner can see and change the keys Orlon runs on."
      />
    )

  const list = keys.data?.keys ?? []
  const main = list.filter((k) => ["REFUSELESS_KEY", "RESEND_KEY"].includes(k.name))
  const direct = list.filter((k) => !main.includes(k))

  return (
    <div className="space-y-5">
      <PageHead
        title="API keys"
        description={`The provider keys Orlon runs on. A key saved here is stored encrypted, replaces the Cloudflare secret of the same name, and reaches every server within ${keys.data?.refreshSeconds ?? 30} seconds. Saved keys are never shown again.`}
      />
      {keys.isPending ? (
        <AdminSkeleton rows={4} />
      ) : keys.isError ? (
        <AdminQueryError error={keys.error} onRetry={() => keys.refetch()} />
      ) : (
        <>
          <Panel title="Core services" flush>
            <ul className="divide-border/50 divide-y">
              {main.map((item) => (
                <KeyRow key={item.name} item={item} />
              ))}
            </ul>
          </Panel>
          <Panel
            title="Direct model routes"
            hint="Optional. With a key, models these providers serve are asked directly, usually faster and cheaper."
            flush
          >
            <ul className="divide-border/50 divide-y">
              {direct.map((item) => (
                <KeyRow key={item.name} item={item} />
              ))}
            </ul>
          </Panel>
          <p className="text-muted-foreground flex items-start gap-2 text-[13px] leading-5">
            <KeyRound className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
            Sign-in, admin, backup and payment secrets aren’t listed: they stay in Cloudflare, so a stolen dashboard
            session can’t lock you out.
          </p>
        </>
      )}
    </div>
  )
}
