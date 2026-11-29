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
  const resolver = useRef<((value: boolean) => void) | null>(null)

  const ask = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        if (resolver.current) return resolve(false)
        resolver.current = resolve
        setCode("")
        setError(null)
        setOpen(true)
      }),
    []
  )

  useEffect(() => {
    const unregister = setReauthHandler(ask)
    return () => {
      unregister()
      resolver.current?.(false)
      resolver.current = null
    }
  }, [ask])

  const finish = useCallback((value: boolean) => {
    resolver.current?.(value)
    resolver.current = null
    setOpen(false)
    setCode("")
    setError(null)
  }, [])

  const verify = async (value: string) => {
    if (value.length !== 6 || busy) return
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
