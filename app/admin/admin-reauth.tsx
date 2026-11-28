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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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
        resolver.current = resolve
        setCode("")
        setError(null)
        setOpen(true)
      }),
    []
  )

  useEffect(() => setReauthHandler(ask), [ask])

  const finish = useCallback((value: boolean) => {
    resolver.current?.(value)
    resolver.current = null
    setOpen(false)
    setCode("")
    setError(null)
  }, [])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const value = code.replace(/\D/g, "").slice(0, 6)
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

  return (
    <>
      {children}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && !busy) finish(false)
        }}
      >
        <DialogContent className="gap-0 rounded-lg p-5 sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[15px]">
              <ShieldCheck className="size-4" strokeWidth={1.8} />
              Confirm it’s you
            </DialogTitle>
            <DialogDescription className="text-[12px] leading-5">
              This change affects people or spending. Enter the current code
              from your authenticator.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="mt-4">
            <Label htmlFor="reauth-code" className="sr-only">
              Authenticator code
            </Label>
            <Input
              id="reauth-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="000000"
              className="h-11 text-center font-mono text-[18px] tracking-[0.35em]"
              disabled={busy}
            />
            <p
              role={error ? "alert" : undefined}
              className="text-destructive mt-1.5 min-h-4 text-[11px] leading-4"
            >
              {error}
            </p>
            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-full px-3"
                onClick={() => finish(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-8 rounded-full px-3"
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
