"use client"

import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { OneTimeCode } from "@/components/ui/one-time-code"
import { toast } from "@/components/ui/toast"
import { copyText } from "@/lib/clipboard"
import { fetchClient } from "@/lib/fetch"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { cn } from "@/lib/utils"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  ShieldCheck,
  Smartphone,
} from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { useEffect, useId, useRef, useState } from "react"
import { formatDate, Group } from "./shared"

type MfaStatus = {
  available: boolean
  enrolled: boolean
  enrolledAt: number | null
  recoveryRemaining: number
}

type Setup = { secret: string; uri: string; account: string }

type View = "overview" | "setup" | "codes" | "replace" | "disable"

async function readError(reply: Response, fallback: string) {
  try {
    const data = await reply.json()
    if (typeof data?.error === "string" && data.error) return data.error
  } catch {
    // fall through
  }
  return fallback
}

function useMfaStatus(username: string | null) {
  return useQuery({
    queryKey: ["orlon-mfa", username],
    enabled: Boolean(username),
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<MfaStatus> => {
      const reply = await fetch("/api/orlon/account/mfa", {
        cache: "no-store",
      })
      if (!reply.ok) throw new Error(await readError(reply, "Try again."))
      return (await reply.json()) as MfaStatus
    },
  })
}

function StatusPill({ enabled }: { enabled: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[11px] leading-none font-medium",
        enabled
          ? "bg-success/12 text-success"
          : "bg-muted text-muted-foreground"
      )}
    >
      {enabled && (
        <span aria-hidden className="size-1.5 rounded-full bg-current" />
      )}
      {enabled ? "Enabled" : "Off"}
    </span>
  )
}

/** One row in Account → Security, with the whole setup flow in a dialog. */
export function MfaSettings() {
  const { account } = useOrlonAccount()
  const username = account.state === "signedIn" ? account.user.username : null
  const queryClient = useQueryClient()
  const status = useMfaStatus(username)
  const [open, setOpen] = useState(false)
  const showSkeleton = useDelayedLoading(status.isLoading)

  if (!username) return null

  const enabled = status.data?.enrolled === true
  const unavailable = status.data?.available === false
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["orlon-mfa", username] })

  const pill = showSkeleton ? null : status.isError ? (
    <span className="text-muted-foreground text-[11px] font-medium">
      Couldn&apos;t load
    </span>
  ) : unavailable ? (
    <span className="text-muted-foreground text-[11px] font-medium">
      Unavailable
    </span>
  ) : (
    <StatusPill enabled={enabled} />
  )

  const action = status.isError ? (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      className="h-8 shrink-0 rounded-full px-3.5 pointer-coarse:min-h-11"
      onClick={() => void status.refetch()}
    >
      Retry
    </Button>
  ) : showSkeleton ? (
    <span className="bg-muted/60 skeleton-in h-5 w-16 shrink-0 rounded-full" />
  ) : unavailable ? null : (
    <Button
      type="button"
      size="sm"
      variant={enabled ? "secondary" : "default"}
      className="h-8 shrink-0 rounded-full px-3.5 pointer-coarse:min-h-11"
      onClick={() => setOpen(true)}
    >
      {enabled ? "Manage" : "Set up"}
    </Button>
  )

  return (
    <>
      <Group label="Security" index={3}>
        <div className="flex min-h-14 items-center gap-3 px-4 py-3">
          <span
            className={cn(
              "grid size-8 shrink-0 place-items-center rounded-full",
              enabled
                ? "bg-success/12 text-success"
                : "bg-accent text-foreground/75"
            )}
          >
            <ShieldCheck className="size-[18px]" strokeWidth={1.8} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
            <p className="text-[15px] leading-5 font-medium text-pretty">
              Two-factor authentication
            </p>
            <span className="shrink-0">{pill}</span>
          </div>
          <span className="shrink-0">{action}</span>
        </div>
      </Group>
      {status.data && (
        <MfaDialog
          open={open}
          onOpenChange={setOpen}
          status={status.data}
          onChanged={() => void refresh()}
        />
      )}
    </>
  )
}

function MfaDialog({
  open,
  onOpenChange,
  status,
  onChanged,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  status: MfaStatus
  onChanged: () => void
}) {
  const [view, setView] = useState<View>("overview")
  const [setup, setSetup] = useState<Setup | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [codesReplaced, setCodesReplaced] = useState(false)
  const [code, setCode] = useState("")
  const [useRecovery, setUseRecovery] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [loadingSetup, setLoadingSetup] = useState(false)
  const id = useId()
  const codeRef = useRef<HTMLInputElement>(null)

  const startSetup = async () => {
    setLoadingSetup(true)
    setError(null)
    try {
      const reply = await fetchClient("/api/orlon/account/mfa/setup", {
        method: "POST",
      })
      if (!reply.ok)
        throw new Error(
          await readError(reply, "The setup couldn't start. Try again.")
        )
      const data = (await reply.json()) as Setup
      setSetup(data)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The setup couldn't start. Try again."
      )
    } finally {
      setLoadingSetup(false)
    }
  }

  useEffect(() => {
    if (!open) return
    setView(status.enrolled ? "overview" : "setup")
    setSetup(null)
    setCode("")
    setUseRecovery(false)
    setError(null)
    setCodes(null)
    setCopied(null)
    setCodesReplaced(false)
    if (!status.enrolled) void startSetup()
    // The opening decides the starting view; later status refreshes must not
    // replace the recovery codes that were just shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Dialogs inside the Settings modal can leave focus on the close button.
  // A single tap then only moves focus into the field instead of opening the
  // keyboard. Focus the field ourselves whenever a code step is shown.
  useEffect(() => {
    if (!open) return
    if (
      view !== "replace" &&
      view !== "disable" &&
      !(view === "setup" && setup)
    )
      return
    const frame = requestAnimationFrame(() => codeRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open, view, setup])

  const copy = async (value: string, key: string) => {
    if (!(await copyText(value))) {
      toast({
        title: "Couldn't copy. Select the text instead.",
        status: "error",
      })
      return
    }
    setCopied(key)
    window.setTimeout(() => setCopied(null), 1500)
  }

  const submitSetup = async (event?: React.FormEvent, value = code) => {
    event?.preventDefault()
    if (busy || value.length !== 6) return
    setBusy(true)
    setError(null)
    try {
      const reply = await fetchClient("/api/orlon/account/mfa/enable", {
        method: "POST",
        body: JSON.stringify({ code: value }),
      })
      if (!reply.ok)
        throw new Error(await readError(reply, "That code didn't match."))
      const data = await reply.json()
      setCodes(
        Array.isArray(data?.recoveryCodes)
          ? data.recoveryCodes.filter(
              (value: unknown): value is string => typeof value === "string"
            )
          : []
      )
      setCodesReplaced(false)
      setView("codes")
      setCode("")
      onChanged()
      toast({ title: "Authenticator turned on.", status: "success" })
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "That code didn't match. Try again."
      )
    } finally {
      setBusy(false)
    }
  }

  const submitCode = async (
    event: React.FormEvent | undefined,
    action: "replace" | "disable",
    value = code
  ) => {
    event?.preventDefault()
    if (busy || !value.trim()) return
    setBusy(true)
    setError(null)
    try {
      const reply = await fetchClient(
        `/api/orlon/account/mfa/${action === "replace" ? "recovery" : "disable"}`,
        { method: "POST", body: JSON.stringify({ code: value }) }
      )
      if (!reply.ok)
        throw new Error(
          await readError(reply, "That code didn't match. Try again.")
        )
      setCode("")
      if (action === "replace") {
        const data = await reply.json()
        setCodes(
          Array.isArray(data?.recoveryCodes)
            ? data.recoveryCodes.filter(
                (value: unknown): value is string => typeof value === "string"
              )
            : []
        )
        setCodesReplaced(true)
        setView("codes")
        onChanged()
        toast({ title: "New recovery codes created.", status: "success" })
        return
      }
      onChanged()
      toast({
        title: "Two-factor authentication turned off.",
        status: "success",
      })
      onOpenChange(false)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "That code didn't match. Try again."
      )
    } finally {
      setBusy(false)
    }
  }

  const heading =
    view === "setup"
      ? {
          title: "Set up two-factor authentication",
          description:
            "Scan the code with an authenticator app, then enter the six-digit code it shows.",
        }
      : view === "codes"
        ? {
            title: "Save your recovery codes",
            description: "Each code works once. They are shown only now.",
          }
        : view === "replace"
          ? {
              title: "Replace recovery codes",
              description:
                "Enter a current authenticator or recovery code first.",
            }
          : view === "disable"
            ? {
                title: "Turn off two-factor authentication",
                description:
                  "Your next sign-ins will only ask for your Orlon password.",
              }
            : {
                title: "Two-factor authentication",
                description:
                  "A six-digit code is required when signing in on a new browser.",
              }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(var(--app-height,100dvh)-2rem)] [scrollbar-width:thin] gap-0 overflow-y-auto p-6 max-sm:top-[calc(var(--app-top,0px)+var(--app-height,100dvh)/2)] sm:max-w-[420px]">
        <DialogHeader className="mb-5 text-left">
          <span
            className={cn(
              "mb-3 grid size-9 place-items-center rounded-full",
              status.enrolled
                ? "bg-success/12 text-success"
                : "bg-accent text-foreground"
            )}
          >
            <ShieldCheck className="size-[18px]" strokeWidth={1.8} />
          </span>
          <DialogTitle className="text-lg font-medium tracking-tight">
            {heading.title}
          </DialogTitle>
          <DialogDescription>{heading.description}</DialogDescription>
        </DialogHeader>

        {view === "overview" && (
          <div className="flex flex-col gap-3.5">
            <div className="border-border/50 bg-muted/20 rounded-xl border px-3.5 py-3">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Status</span>
                <span className="text-success inline-flex items-center gap-1.5 font-medium">
                  <span
                    aria-hidden
                    className="size-1.5 rounded-full bg-current"
                  />
                  Enabled
                </span>
              </div>
              <div className="border-border/40 mt-2 flex items-center justify-between gap-3 border-t pt-2 text-sm">
                <span className="text-muted-foreground">Enabled</span>
                <span className="font-medium">
                  {formatDate(status.enrolledAt) ?? "—"}
                </span>
              </div>
              <div className="border-border/40 mt-2 flex items-center justify-between gap-3 border-t pt-2 text-sm">
                <span className="text-muted-foreground">Recovery codes</span>
                <span className="font-medium">
                  {status.recoveryRemaining} remaining
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="secondary"
                className="h-9 w-full justify-start gap-2 rounded-full px-4 text-sm"
                onClick={() => {
                  setCode("")
                  setError(null)
                  setView("replace")
                }}
              >
                <KeyRound className="size-3.5" strokeWidth={1.8} />
                Replace recovery codes
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="text-muted-foreground hover:text-destructive h-9 w-full justify-start gap-2 rounded-full px-4 text-sm"
                onClick={() => {
                  setCode("")
                  setError(null)
                  setView("disable")
                }}
              >
                Turn off two-factor authentication
              </Button>
            </div>
          </div>
        )}

        {view === "setup" && (
          <div className="flex flex-col gap-4">
            {loadingSetup && !setup && !error && (
              <div className="text-muted-foreground flex items-center gap-2 py-6 text-sm">
                <Loader2 className="size-4 animate-spin" />
                Preparing your authenticator…
              </div>
            )}
            {error && !setup && (
              <div className="flex flex-col gap-2">
                <p role="alert" className="text-destructive text-sm">
                  {error}
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-fit rounded-full"
                  onClick={() => void startSetup()}
                  disabled={loadingSetup}
                >
                  {loadingSetup && (
                    <Loader2 className="size-3.5 animate-spin" />
                  )}
                  Try again
                </Button>
              </div>
            )}
            {setup && (
              <>
                <div className="flex justify-center">
                  <div className="rounded-2xl bg-white p-3 shadow-xs">
                    <QRCodeSVG
                      value={setup.uri}
                      size={164}
                      level="M"
                      marginSize={2}
                      bgColor="#ffffff"
                      fgColor="#111111"
                      title="Authenticator setup QR code"
                    />
                  </div>
                </div>
                <div className="border-border/50 rounded-xl border px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground text-xs">
                      Can&apos;t scan it? Use this setup key
                    </span>
                    <button
                      type="button"
                      onClick={() => void copy(setup.secret, "secret")}
                      aria-label="Copy setup key"
                      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring grid size-7 shrink-0 place-items-center rounded-md transition-colors outline-none focus-visible:ring-[3px]"
                    >
                      {copied === "secret" ? (
                        <Check className="size-3.5" strokeWidth={2} />
                      ) : (
                        <Copy className="size-3.5" strokeWidth={1.8} />
                      )}
                    </button>
                  </div>
                  <code className="mt-1 block truncate font-mono text-xs">
                    {setup.secret}
                  </code>
                  <a
                    href={setup.uri}
                    className="text-muted-foreground hover:text-foreground mt-2 inline-flex items-center gap-1.5 text-xs font-medium underline-offset-4 transition-colors hover:underline"
                  >
                    <Smartphone className="size-3.5" strokeWidth={1.8} />
                    Open in authenticator
                  </a>
                </div>
                <form
                  onSubmit={(event) => void submitSetup(event)}
                  className="flex flex-col gap-2.5"
                >
                  <OneTimeCode
                    value={code}
                    onChange={(next) => {
                      setCode(next)
                      if (next) setError(null)
                    }}
                    onComplete={(next) => void submitSetup(undefined, next)}
                    status={error ? "error" : "idle"}
                    disabled={busy}
                    autoFocus
                    ariaLabel="Authenticator code"
                  />
                  <p
                    role={error ? "alert" : undefined}
                    className="text-destructive min-h-4 text-xs"
                  >
                    {error}
                  </p>
                  <Button
                    type="submit"
                    className="h-9 w-full rounded-full"
                    disabled={busy || code.length !== 6}
                  >
                    {busy ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <KeyRound className="size-3.5" strokeWidth={1.8} />
                    )}
                    Turn on two-factor authentication
                  </Button>
                </form>
              </>
            )}
          </div>
        )}

        {view === "codes" && (
          <div className="flex flex-col gap-3.5">
            <div className="border-border/50 bg-muted/20 grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border p-3.5 font-mono text-xs">
              {codes?.map((value) => <span key={value}>{value}</span>)}
            </div>
            {codesReplaced && (
              <p className="text-muted-foreground text-xs leading-5">
                Older codes no longer work.
              </p>
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-9 flex-1 rounded-full"
                onClick={() => void copy(codes?.join("\n") ?? "", "all")}
              >
                {copied === "all" ? (
                  <Check className="size-3.5" strokeWidth={2} />
                ) : (
                  <Copy className="size-3.5" strokeWidth={1.8} />
                )}
                Copy all
              </Button>
              <Button
                type="button"
                className="h-9 flex-1 rounded-full"
                onClick={() => onOpenChange(false)}
              >
                I saved them
              </Button>
            </div>
          </div>
        )}

        {(view === "replace" || view === "disable") && (
          <form
            onSubmit={(event) => void submitCode(event, view)}
            className="flex flex-col gap-2.5"
          >
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <Label htmlFor={`${id}-current-code`}>
                  {useRecovery ? "Recovery code" : "Authenticator code"}
                </Label>
                <button
                  type="button"
                  onClick={() => {
                    setUseRecovery((value) => !value)
                    setCode("")
                    setError(null)
                  }}
                  className="text-muted-foreground hover:text-foreground text-[0.75rem] underline-offset-4 transition-colors hover:underline"
                >
                  {useRecovery
                    ? "Use an authenticator code"
                    : "Use a recovery code"}
                </button>
              </div>
              {useRecovery ? (
                <Input
                  id={`${id}-current-code`}
                  value={code}
                  onChange={(event) => {
                    setCode(
                      event.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9-]/g, "")
                        .slice(0, 12)
                    )
                    setError(null)
                  }}
                  autoComplete="one-time-code"
                  autoFocus
                  placeholder="XXXXX-XXXXX"
                  ref={codeRef}
                  className="h-11 rounded-xl text-center font-mono text-sm tracking-[0.14em]"
                  disabled={busy}
                />
              ) : (
                <OneTimeCode
                  value={code}
                  onChange={(next) => {
                    setCode(next)
                    if (next) setError(null)
                  }}
                  status={error ? "error" : "idle"}
                  disabled={busy}
                  autoFocus
                  ariaLabel="Authenticator code"
                  inputId={`${id}-current-code`}
                />
              )}
            </div>
            <p
              role={error ? "alert" : undefined}
              className="text-destructive min-h-4 text-xs"
            >
              {error}
            </p>
            <Button
              type="submit"
              variant={view === "disable" ? "destructive" : "default"}
              className="h-9 w-full rounded-full"
              disabled={busy || !code.trim()}
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              {view === "disable"
                ? "Turn off two-factor authentication"
                : "Create new recovery codes"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground h-8 min-h-11 w-full rounded-full text-xs md:min-h-8"
              onClick={() => {
                setCode("")
                setError(null)
                setView("overview")
              }}
              disabled={busy}
            >
              Back
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
