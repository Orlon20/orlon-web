"use client"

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
import { fetchClient } from "@/lib/fetch"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { Loader2 } from "lucide-react"
import { useId, useState } from "react"

async function post(body: Record<string, string>) {
  const response = await fetchClient("/api/orlon/account/billing-email", {
    method: "POST",
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error || "That didn't work. Try again.")
  }
}

/** Link a separate Ko-fi payment email, proven with an emailed code. */
export function BillingEmailDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { refresh } = useOrlonAccount()
  const [step, setStep] = useState<"email" | "code">("email")
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const id = useId()

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setStep("email")
      setCode("")
      setError(null)
    }
    onOpenChange(next)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      if (step === "email") {
        await post({ action: "send", email: email.trim() })
        setStep("code")
      } else {
        await post({ action: "check", code })
        await refresh()
        handleOpenChange(false)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That didn't work.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-5 sm:max-w-[380px]">
        <DialogHeader className="mb-4 text-left">
          <DialogTitle className="text-base font-medium tracking-tight">
            Link your Ko-fi email
          </DialogTitle>
          <DialogDescription>
            {step === "email"
              ? "Enter the email you use for Ko-fi payments."
              : `Enter the six-digit code we sent to ${email.trim()}.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
          {step === "email" ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-email`}>Ko-fi email</Label>
              <Input
                id={`${id}-email`}
                type="email"
                autoComplete="email"
                autoFocus
                value={email}
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-code`}>Code</Label>
              <Input
                id={`${id}-code`}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                className="tracking-[0.3em]"
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
              />
            </div>
          )}
          <p
            id={`${id}-error`}
            role="alert"
            className="text-destructive min-h-5 text-xs leading-5"
          >
            {error}
          </p>
          <Button
            type="submit"
            className="h-9 w-full pointer-coarse:min-h-11"
            disabled={
              busy || (step === "email" ? !email.trim() : code.length !== 6)
            }
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : step === "email" ? (
              "Send code"
            ) : (
              "Verify"
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
