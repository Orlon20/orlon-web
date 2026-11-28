"use client"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import { fetchClient } from "@/lib/fetch"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { cn } from "@/lib/utils"
import { KeyRound, Loader2, ShieldCheck } from "lucide-react"
import { useCallback, useEffect, useId, useRef, useState } from "react"

type Pending = { username: string; expiresAt: number }

/**
 * The sign-in step shared by password and Google sign-in. It appears only
 * when the server is holding a valid Orlon session behind an authenticator
 * check, so a paused sign-in can never be mistaken for a finished one.
 */
export function OrlonMfaChallenge() {
  const { verifyMfa } = useOrlonAccount()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)
  const [recovery, setRecovery] = useState(false)
  const [code, setCode] = useState("")
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const succeeded = useRef(false)
  const codeRef = useRef<HTMLInputElement>(null)
  const id = useId()

  const check = useCallback(async () => {
    try {
      const reply = await fetch("/api/orlon/account/mfa/challenge", {
        cache: "no-store",
      })
      const data = await reply.json().catch(() => null)
      if (
        data?.pending === true &&
        typeof data.username === "string" &&
        typeof data.expiresAt === "number"
      ) {
        succeeded.current = false
        setPending({ username: data.username, expiresAt: data.expiresAt })
        setCode("")
        setRecovery(false)
        setError(null)
        setOpen(true)
      }
    } catch {
      // A failed check simply means no paused sign-in is shown; the person
      // can sign in normally.
    }
  }, [])

  useEffect(() => {
    void check()
    const onRequired = () => void check()
    window.addEventListener("orlon:mfa-required", onRequired)
    return () => window.removeEventListener("orlon:mfa-required", onRequired)
  }, [check])

  const cancel = useCallback(async () => {
    setPending(null)
    setCode("")
    setError(null)
    try {
      await fetchClient("/api/orlon/account/mfa/challenge", {
        method: "DELETE",
      })
    } catch {
      // The cookie expires on its own even if this request cannot finish.
    }
  }, [])

  const changeOpen = (next: boolean) => {
    setOpen(next)
    if (!next && !succeeded.current) void cancel()
  }

  const verify = async (value: string) => {
    if (busy || !pending) return
    setBusy(true)
    setError(null)
    try {
      await verifyMfa(value, remember)
      succeeded.current = true
      setOpen(false)
      setPending(null)
      toast({ title: "Signed in.", status: "success" })
      // A full load is what lets a server gate that was rendered before the
      // challenge (including the admin console) see the new session cookie.
      window.location.reload()
    } catch (caught) {
      if (recovery) setCode("")
      setError(
        caught instanceof Error
          ? caught.message
          : "That code didn’t work. Try again."
      )
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    void verify(code)
  }

  const normalized = code.replace(/[^A-Za-z0-9]/g, "")
  const canSubmit = recovery ? normalized.length >= 8 : /^[0-9]{6}$/.test(code)

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        className="max-h-[calc(var(--app-height,100dvh)-1rem)] [scrollbar-width:thin] gap-0 overflow-y-auto p-6 max-sm:top-[calc(var(--app-top,0px)+var(--app-height,100dvh)/2)] sm:max-w-[400px]"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          codeRef.current?.focus()
        }}
      >
        <DialogHeader className="mb-5 text-left">
          <span className="bg-accent text-foreground mb-3 grid size-9 place-items-center rounded-full">
            <ShieldCheck className="size-[18px]" strokeWidth={1.8} />
          </span>
          <DialogTitle className="text-lg font-medium tracking-tight">
            Two-factor authentication
          </DialogTitle>
          <DialogDescription>
            {pending
              ? `Enter the code from your authenticator app for @${pending.username}.`
              : "Enter the code from your authenticator app to finish signing in."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col gap-3.5" noValidate>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <Label htmlFor={`${id}-code`}>
                {recovery ? "Recovery code" : "Authenticator code"}
              </Label>
              <button
                type="button"
                onClick={() => {
                  setRecovery((value) => !value)
                  setCode("")
                  setError(null)
                }}
                className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 transition-colors hover:underline"
              >
                {recovery ? "Use authenticator" : "Use a recovery code"}
              </button>
            </div>
            {recovery ? (
              <Input
                id={`${id}-code`}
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
                ref={codeRef}
                inputMode="text"
                autoComplete="one-time-code"
                placeholder="XXXXX-XXXXX"
                className="h-11 rounded-xl text-center font-mono text-sm tracking-[0.14em]"
                disabled={busy}
                aria-invalid={Boolean(error) || undefined}
              />
            ) : (
              <OneTimeCode
                value={code}
                onChange={(next) => {
                  setCode(next)
                  if (next) setError(null)
                }}
                onComplete={(next) => void verify(next)}
                status={error ? "error" : "idle"}
                disabled={busy}
                autoFocus
                ariaLabel="Authenticator code"
                inputId={`${id}-code`}
              />
            )}
          </div>

          <label className="text-muted-foreground flex cursor-pointer items-start gap-2.5 text-xs leading-5">
            <Checkbox
              checked={remember}
              onCheckedChange={(value) => setRemember(value === true)}
              disabled={busy}
              className="mt-0.5"
            />
            <span>
              Remember this browser for 30 days
              <span className="block text-[11px] leading-4 opacity-80">
                Skip this step next time on this device.
              </span>
            </span>
          </label>

          {error && (
            <p role="alert" className="text-destructive text-sm leading-5">
              {error}
            </p>
          )}

          <Button
            type="submit"
            className="h-9 w-full rounded-full"
            disabled={!canSubmit || busy}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" strokeWidth={2} />
            ) : (
              <KeyRound className="size-3.5" strokeWidth={1.8} />
            )}
            Verify and sign in
          </Button>
        </form>

        <p className="text-muted-foreground mt-3 text-center text-xs leading-5">
          Lost your authenticator? Use one of the recovery codes you saved when
          you turned it on.
        </p>
      </DialogContent>
    </Dialog>
  )
}
