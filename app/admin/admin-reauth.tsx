"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { OneTimeCode } from "@/components/ui/one-time-code"
import { reauthAdmin, setReauthHandler } from "@/lib/admin/client"
import { Loader2, ShieldCheck } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Sensitive writes occasionally ask for a fresh authenticator code. The
 * server decides when (its MFA window is ten minutes); this dialog only
 * collects the code, rotates the session, and lets the original action retry.
 */
export function AdminReauth({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pending = useRef<{
    promise: Promise<boolean>
    resolve: (value: boolean) => void
  } | null>(null)
  const inFlight = useRef(false)

  const ask = useCallback(() => {
    if (pending.current) return pending.current.promise
    let resolveFn!: (value: boolean) => void
    const promise = new Promise<boolean>((resolve) => {
      resolveFn = resolve
    })
    pending.current = { promise, resolve: resolveFn }
    setCode("")
    setError(null)
    setOpen(true)
    return promise
  }, [])

  useEffect(() => {
    const unregister = setReauthHandler(ask)
    return () => {
      unregister()
      pending.current?.resolve(false)
      pending.current = null
    }
  }, [ask])

  const finish = useCallback((value: boolean) => {
    const current = pending.current
    pending.current = null
    current?.resolve(value)
    setOpen(false)
    setCode("")
    setError(null)
  }, [])

  const verify = async (value: string) => {
    if (value.length !== 6 || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      await reauthAdmin(value)
      finish(true)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "That code couldn’t be confirmed."
      )
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    void verify(code)
  }

  return (
    <>
      {children}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && !busy) finish(false)
        }}
      >
        <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4" strokeWidth={1.8} />
              Confirm it’s you
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-5">
              Enter your authenticator code to finish this change.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="mt-4">
            <Label htmlFor="reauth-code" className="sr-only">
              Authenticator code
            </Label>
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
              inputId="reauth-code"
            />
            <p
              role={error ? "alert" : undefined}
              className="text-destructive mt-2 min-h-4 text-xs leading-4"
            >
              {error}
            </p>
            <DialogFooter className="mt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-lg px-3.5 text-xs"
                onClick={() => finish(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-9 rounded-lg px-3.5 text-xs"
                disabled={busy || code.length !== 6}
              >
                {busy && <Loader2 className="size-3.5 animate-spin" />}
                Continue
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
