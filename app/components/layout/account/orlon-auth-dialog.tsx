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
import { READ_ONLY_STAGING } from "@/lib/orlon/read-only"
import { SpinnerGapIcon } from "@phosphor-icons/react"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useId, useState } from "react"

export type AuthMode = "login" | "signup" | "verify"

const COPY: Record<
  AuthMode,
  { title: string; description: string; submit: string }
> = {
  login: {
    title: "Sign in to Orlon",
    description: "Use your Orlon username or email.",
    submit: "Sign in",
  },
  signup: {
    title: "Create your account",
    description: "Keep your plan, limits and preferences across devices.",
    submit: "Create account",
  },
  verify: {
    title: "Verify your email",
    description: "Enter the six-digit code we sent to your email.",
    submit: "Verify",
  },
}

export function OrlonAuthDialog({
  open,
  onOpenChange,
  initialMode,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialMode: AuthMode
}) {
  const { signIn, verify } = useOrlonAccount()
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [username, setUsername] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const id = useId()

  // Each opening starts from the requested step with a clean slate.
  useEffect(() => {
    if (!open) return
    setMode(initialMode)
    setError(null)
    setNotice(null)
    setPassword("")
    setCode("")
  }, [open, initialMode])

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError(null)
    setNotice(null)
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isBusy) return
    setIsBusy(true)
    setError(null)
    setNotice(null)
    try {
      if (mode === "verify") {
        await verify("check", code)
        onOpenChange(false)
        return
      }
      const result = await signIn(mode, {
        username: username.trim(),
        password,
        ...(mode === "signup" ? { email: email.trim() } : {}),
      })
      setPassword("")
      if (result.state === "mfa_required") {
        onOpenChange(false)
        window.dispatchEvent(new Event("orlon:mfa-required"))
        return
      }
      if (result.state === "pending") {
        setMode("verify")
        setNotice(
          result.codeSent === false
            ? "Request a code to finish setting up your account."
            : null
        )
        return
      }
      onOpenChange(false)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "That didn't work. Try again."
      )
    } finally {
      setIsBusy(false)
    }
  }

  const resend = async () => {
    if (isBusy) return
    setIsBusy(true)
    setError(null)
    try {
      await verify("send")
      setNotice("We sent a new code.")
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Couldn't send a code."
      )
    } finally {
      setIsBusy(false)
    }
  }

  const copy = COPY[mode]
  const canSubmit =
    mode === "verify"
      ? /^[0-9]{6}$/.test(code)
      : username.trim().length > 0 &&
        password.length > 0 &&
        (mode === "login" || email.trim().length > 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(var(--app-height,100dvh)-1rem)] [scrollbar-width:thin] gap-0 overflow-y-auto p-6 max-sm:top-[calc(var(--app-top,0px)+var(--app-height,100dvh)/2)] sm:max-w-[380px]">
        <DialogHeader className="mb-5 text-left">
          <DialogTitle className="text-lg font-medium tracking-tight">
            {copy.title}
          </DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        {mode !== "verify" && (
          <GoogleButton
            open={open}
            label={
              mode === "signup" ? "Sign up with Google" : "Continue with Google"
            }
          />
        )}

        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-3.5"
          noValidate
        >
          {mode === "verify" ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-code`}>Code</Label>
              <Input
                id={`${id}-code`}
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                className="h-11 rounded-xl tracking-[0.3em] md:h-10"
              />
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-username`}>
                  {mode === "login" ? "Username or email" : "Username"}
                </Label>
                <Input
                  id={`${id}-username`}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                  className="h-11 rounded-xl md:h-10"
                />
              </div>
              {mode === "signup" && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${id}-email`}>Email</Label>
                  <Input
                    id={`${id}-email`}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    className="h-11 rounded-xl md:h-10"
                  />
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-password`}>Password</Label>
                <Input
                  id={`${id}-password`}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  className="h-11 rounded-xl md:h-10"
                />
              </div>
            </>
          )}

          {/* Reserved line so messages never push the button around. */}
          <p
            role={error ? "alert" : "status"}
            className={
              error
                ? "text-destructive min-h-5 text-sm leading-5"
                : "text-muted-foreground min-h-5 text-sm leading-5"
            }
          >
            {error || notice}
          </p>

          <Button
            type="submit"
            disabled={!canSubmit || isBusy}
            className="h-11 w-full rounded-xl md:h-10"
          >
            {isBusy ? (
              <SpinnerGapIcon className="size-4 animate-spin" />
            ) : (
              copy.submit
            )}
          </Button>
        </form>

        <p className="text-muted-foreground mt-4 text-center text-sm">
          {mode === "login" && !READ_ONLY_STAGING && (
            <>
              New to Orlon?{" "}
              <button
                type="button"
                className="text-foreground underline-offset-4 hover:underline"
                onClick={() => switchMode("signup")}
              >
                Create an account
              </button>
            </>
          )}
          {mode === "login" && READ_ONLY_STAGING && (
            <>Staging only. Sign in with an existing Orlon account.</>
          )}
          {mode === "signup" && (
            <>
              Already have an account?{" "}
              <button
                type="button"
                className="text-foreground underline-offset-4 hover:underline"
                onClick={() => switchMode("login")}
              >
                Sign in
              </button>
            </>
          )}
          {mode === "verify" && (
            <button
              type="button"
              className="text-foreground underline-offset-4 hover:underline disabled:opacity-50"
              onClick={resend}
              disabled={isBusy}
            >
              Send a new code
            </button>
          )}
        </p>
      </DialogContent>
    </Dialog>
  )
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.82-.07-1.6-.2-2.36H12v4.46h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.72Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.57.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.44-3.44A11.94 11.94 0 0 0 12 0 12 12 0 0 0 1.28 6.61l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75Z"
      />
    </svg>
  )
}

/**
 * "Continue with Google" through Orlon's own Google sign-in. It is only
 * enabled when Orlon's API says Google is on and this site is the one
 * Google returns to; otherwise it says why instead of failing on click.
 */
function GoogleButton({ open, label }: { open: boolean; label: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const status = useQuery({
    queryKey: ["google-sign-in"],
    queryFn: async () => {
      const reply = await fetch("/api/orlon/account/google", {
        cache: "no-store",
      })
      return (await reply.json()) as {
        available: boolean
        reason: string | null
      }
    },
    enabled: open,
    staleTime: 5 * 60_000,
    retry: false,
  })
  const available = status.data?.available === true

  const start = async () => {
    if (busy || !available) return
    setBusy(true)
    setError(null)
    try {
      const reply = await fetchClient("/api/orlon/account/google", {
        method: "POST",
        body: JSON.stringify({ returnTo: location.pathname + location.search }),
      })
      const data = await reply.json().catch(() => null)
      if (!reply.ok || typeof data?.url !== "string")
        throw new Error(data?.error || "Google sign-in couldn't start.")
      location.assign(data.url)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Google sign-in couldn't start."
      )
      setBusy(false)
    }
  }

  return (
    <div className="mb-4 flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Button
          type="button"
          variant="outline"
          onClick={start}
          disabled={!available || busy}
          aria-busy={busy || undefined}
          className="h-10 w-full gap-2.5 rounded-lg shadow-none"
        >
          {busy || status.isLoading ? (
            <SpinnerGapIcon className="size-4 animate-spin" />
          ) : (
            <GoogleMark />
          )}
          {label}
        </Button>
        {(error || (status.data && !available && status.data.reason)) && (
          <p
            className={
              error
                ? "text-destructive text-xs"
                : "text-muted-foreground text-xs"
            }
          >
            {error || status.data?.reason}
          </p>
        )}
      </div>
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <span className="bg-border h-px flex-1" />
        or
        <span className="bg-border h-px flex-1" />
      </div>
    </div>
  )
}
