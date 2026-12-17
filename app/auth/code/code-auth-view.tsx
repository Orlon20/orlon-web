"use client"

import { OrlonAuthDialog, type AuthMode } from "@/app/components/layout/account/orlon-auth-dialog"
import { OrlonIcon } from "@/components/icons/orlon"
import { Button } from "@/components/ui/button"
import { csrfToken, fetchClient } from "@/lib/fetch"
import { PLAN_LABELS, useOrlonAccount } from "@/lib/orlon/account-provider"
import { API_ROUTE_CSRF } from "@/lib/routes"
import { Check, Loader2 } from "lucide-react"
import Link from "next/link"
import { useState } from "react"

export function CodeAuthView({
  challenge,
  state,
  port,
  valid,
}: {
  challenge: string
  state: string
  port: number
  valid: boolean
}) {
  const { account, isInitializing, profile, signOut } = useOrlonAccount()
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<AuthMode>("login")
  const [authorizing, setAuthorizing] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const openAuth = (mode: AuthMode) => {
    setAuthMode(mode)
    setAuthOpen(true)
  }

  const authorize = async () => {
    if (authorizing || completed) return
    setAuthorizing(true)
    setError(null)
    try {
      if (!csrfToken()) await fetch(API_ROUTE_CSRF)
      const response = await fetchClient("/api/orlon/code-auth/authorize", {
        method: "POST",
        body: JSON.stringify({ challenge, state, port }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || typeof data?.redirectUrl !== "string") {
        throw new Error(
          typeof data?.error === "string" && data.error
            ? data.error
            : "Could not authorize Orlon Code. Try again."
        )
      }
      setCompleted(true)
      window.location.href = data.redirectUrl
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not authorize Orlon Code. Try again."
      )
      setAuthorizing(false)
    }
  }

  return (
    <main className="bg-background text-foreground grid min-h-dvh w-full min-w-0 flex-1 place-items-center px-4 py-6 sm:p-8">
      <section aria-labelledby="code-auth-title" className="border-border bg-card flex w-full max-w-96 flex-col gap-6 rounded-2xl border p-5 shadow-sm sm:p-6">
        <header className="flex flex-col items-center gap-3 text-center">
          <div className="border-border bg-muted grid size-11 place-items-center rounded-xl border" aria-hidden="true">
            <OrlonIcon className="text-foreground size-5" />
          </div>
          <div className="flex flex-col gap-1">
            <h1 id="code-auth-title" className="text-xl font-medium tracking-tight">
              {completed ? "Signed in to Orlon Code" : "Sign in to Orlon Code"}
            </h1>
            <p className="text-muted-foreground text-[13px] leading-5">
              {!valid
                ? "This sign-in link is incomplete. Start again from Orlon Code."
                : completed
                  ? "You can close this tab and return to Orlon Code."
                  : account.state === "signedIn"
                    ? "Connect the account shown below to the desktop app."
                    : "Sign in with your Orlon account to connect the desktop app."}
            </p>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="bg-destructive/10 text-destructive rounded-lg px-3 py-2 text-sm leading-5 wrap-break-word"
          >
            {error}
          </div>
        )}

        {!valid ? (
          <Button asChild variant="secondary" className="min-h-11 w-full rounded-lg">
            <Link href="/download#orlon-code">Back to Orlon Code</Link>
          </Button>
        ) : isInitializing ? (
          <div role="status" className="text-muted-foreground flex min-h-11 items-center justify-center gap-2 text-sm">
            <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" />
            <span>Checking your session…</span>
          </div>
        ) : completed ? (
          <div role="status" className="bg-muted text-foreground flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium">
            <Check aria-hidden="true" className="size-4" />
            <span>Connected to Orlon Code</span>
          </div>
        ) : account.state === "signedIn" ? (
          <div className="flex flex-col gap-3">
            <div className="border-border bg-background flex items-center justify-between gap-3 rounded-lg border p-3">
              <div className="flex min-w-0 items-center gap-3">
                {profile?.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- user avatar data/https URL
                  <img
                    src={profile.image}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="size-8 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="bg-muted text-foreground grid size-8 shrink-0 place-items-center rounded-full text-xs font-medium">
                    {(profile?.name || account.user.username)
                      .slice(0, 1)
                      .toUpperCase()}
                  </div>
                )}
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">
                    {profile?.name || account.user.username}
                  </span>
                  <span className="text-muted-foreground truncate text-xs">
                    @{account.user.username}
                  </span>
                </div>
              </div>
              {account.user.plan && (
                <span className="text-muted-foreground shrink-0 text-xs">
                  {PLAN_LABELS[account.user.plan]}
                </span>
              )}
            </div>

            <Button
              type="button"
              size="lg"
              disabled={authorizing}
              onClick={() => void authorize()}
              className="min-h-11 w-full rounded-lg text-sm font-medium"
            >
              {authorizing ? (
                <>
                  <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" />
                  Connecting…
                </>
              ) : (
                "Connect Orlon Code"
              )}
            </Button>

            <button
              type="button"
              disabled={authorizing}
              onClick={() => void signOut()}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center self-center rounded-lg px-3 text-sm transition-colors outline-none focus-visible:ring-[3px]"
            >
              Use a different account
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {account.state === "pending" && (
              <p className="text-muted-foreground text-center text-xs">
                Verify @{account.user.username} first to continue.
              </p>
            )}
            <Button
              type="button"
              size="lg"
              onClick={() =>
                openAuth(account.state === "pending" ? "verify" : "login")
              }
              className="min-h-11 w-full rounded-lg text-sm font-medium"
            >
              {account.state === "pending" ? "Verify email" : "Sign in"}
            </Button>
            {account.state !== "pending" && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => openAuth("signup")}
                className="min-h-11 w-full rounded-lg text-sm font-medium"
              >
                Create account
              </Button>
            )}
          </div>
        )}
      </section>

      <OrlonAuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        initialMode={authMode}
      />
    </main>
  )
}
