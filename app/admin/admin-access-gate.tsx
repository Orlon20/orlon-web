"use client"

import { GoogleMark } from "@/components/icons/google-mark"
import { OrlonIcon } from "@/components/icons/orlon"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { OneTimeCode } from "@/components/ui/one-time-code"
import type { AdminDeniedReason } from "@/lib/admin/identity"
import { copyText } from "@/lib/clipboard"
import { csrfToken } from "@/lib/fetch"
import type { GoogleAvailability } from "@/lib/orlon/google"
import { cn } from "@/lib/utils"
import {
  ArrowRight,
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  MailCheck,
  ShieldCheck,
  Smartphone,
  TriangleAlert,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { QRCodeSVG } from "qrcode.react"
import { useEffect, useRef, useState } from "react"

export type AdminGateView = {
  state:
    | "signedOut"
    | "pending"
    | "unsure"
    | "denied"
    | "mfa_setup"
    | "mfa_required"
  reason?: AdminDeniedReason
  user: {
    username: string
    name: string | null
    email: string | null
    created: number
  } | null
  recoveryRemaining?: number
  mfaSource?: "account" | "admin" | null
  /** Where a successful sign-in opens; may be a section, not the overview. */
  home: string
}

function TopLeftBrand() {
  return (
    <header className="flex h-14 shrink-0 items-center px-5 sm:px-6">
      <div className="flex items-center gap-2 text-sm font-medium tracking-tight">
        <OrlonIcon className="text-foreground h-3.5 w-auto" />
        <span>Orlon Console</span>
      </div>
    </header>
  )
}

function Shell({
  children,
  wide = false,
}: {
  children: React.ReactNode
  wide?: boolean
}) {
  return (
    <main className="orlon-app-shell bg-background text-foreground fixed inset-0 flex flex-col overflow-hidden">
      <TopLeftBrand />
      <div className="flex min-h-0 w-full flex-1 items-center justify-center overflow-y-auto px-5 py-8">
        <div
          className={cn(
            "bg-card border-border/60 [box-shadow:var(--dialog-shadow)] mx-auto w-full rounded-2xl border p-5 sm:p-6",
            wide ? "max-w-[440px]" : "max-w-[380px]"
          )}
        >
          {children}
        </div>
      </div>
    </main>
  )
}

function Notice({
  tone = "muted",
  children,
}: {
  tone?: "muted" | "danger" | "warning"
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-4.5",
        tone === "danger"
          ? "border-destructive/25 bg-destructive/5 text-destructive"
          : tone === "warning"
            ? "border-warning/30 bg-warning/5 text-foreground"
            : "border-border/60 bg-card text-muted-foreground"
      )}
    >
      {tone === "danger" ? (
        <CircleAlert className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} />
      ) : tone === "warning" ? (
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} />
      ) : (
        <LockKeyhole className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} />
      )}
      <div className="min-w-0">{children}</div>
    </div>
  )
}

async function csrfHeaders() {
  if (!document.cookie.includes("csrf_token=")) {
    await fetch("/api/csrf").catch(() => undefined)
  }
  return {
    "x-csrf-token": csrfToken(),
    "Content-Type": "application/json",
  }
}

function SignIn({
  home,
  initialGoogle,
}: {
  home: string
  initialGoogle?: GoogleAvailability
}) {
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [google, setGoogle] = useState<GoogleAvailability | null>(
    initialGoogle ?? null
  )

  useEffect(() => {
    if (initialGoogle) return
    fetch("/api/orlon/account/google", { cache: "no-store" })
      .then((response) => response.json())
      .then((value) =>
        setGoogle({
          available: value?.available === true,
          reason: typeof value?.reason === "string" ? value.reason : null,
        })
      )
      .catch(() => setGoogle({ available: false, reason: null }))
  }, [initialGoogle])

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const username = String(fields.get("username") || "").trim()
    const password = String(fields.get("password") || "")
    if (!username || !password) {
      setError("Enter your Orlon username or email and password.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/orlon/account/login", {
        method: "POST",
        headers: await csrfHeaders(),
        body: JSON.stringify({ username, password }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        setError(
          response.status === 429
            ? "Sign-in is temporarily locked. Wait five minutes before trying again."
            : response.status === 401
              ? "That sign-in didn’t match. Check the saved password and try your Orlon username."
              : typeof data?.error === "string"
                ? data.error
                : "Orlon couldn’t sign you in. Try again."
        )
        return
      }
      // The Orlon account has an authenticator. Open the shared challenge
      // instead of refreshing a page the server still sees as signed out.
      if (data?.state === "mfa_required") {
        window.dispatchEvent(new Event("orlon:mfa-required"))
        return
      }
      // A full navigation makes the new session cookie visible to the server
      // gate; a client refresh can reuse the pre-sign-in layout.
      window.location.assign(home)
    } catch {
      setError("Orlon can’t be reached right now. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const withGoogle = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/orlon/account/google", {
        method: "POST",
        headers: await csrfHeaders(),
        body: JSON.stringify({ returnTo: "/admin" }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || typeof data?.url !== "string") {
        setError(
          typeof data?.error === "string"
            ? data.error
            : "Google sign-in couldn’t start. Try again."
        )
        return
      }
      window.location.href = data.url
    } catch {
      setError("Google sign-in couldn’t start. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <div className="animate-in fade-in-0 slide-in-from-bottom-1 duration-300">
        <h1 className="text-2xl font-semibold tracking-tight">Orlon Console</h1>
        <p className="text-muted-foreground mt-1 text-sm leading-5">
          Sign in with your Orlon account.
        </p>

        {google?.available && (
          <>
            <Button
              type="button"
              variant="outline"
              className="mt-5 h-10 w-full gap-2.5 rounded-xl shadow-none"
              onClick={withGoogle}
              disabled={busy}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <GoogleMark />
              )}
              Continue with Google
            </Button>
            <div className="my-4 flex items-center gap-3">
              <div className="bg-border/60 h-px flex-1" />
              <span className="text-muted-foreground text-xs">or</span>
              <div className="bg-border/60 h-px flex-1" />
            </div>
          </>
        )}

        <form onSubmit={signIn} className={cn(!google?.available && "mt-5")}>
          <Label htmlFor="admin-account">Username or email</Label>
          <Input
            id="admin-account"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            autoFocus
            placeholder="you@example.com"
            className="mt-1.5 h-11 rounded-xl md:h-10"
            disabled={busy}
          />
          <Label htmlFor="admin-password" className="mt-3 block">
            Password
          </Label>
          <div className="relative mt-1.5">
            <Input
              id="admin-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              required
              placeholder="Your Orlon password"
              className="h-11 rounded-xl pe-10 md:h-10"
              disabled={busy}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-muted-foreground absolute inset-y-0 end-0 h-full w-10"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((shown) => !shown)}
            >
              {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </Button>
          </div>
          <p
            role={error ? "alert" : undefined}
            className="text-destructive mt-1.5 min-h-5 text-[12px] leading-5"
          >
            {error}
          </p>
          <Button
            type="submit"
            className="mt-1 h-11 w-full rounded-xl md:h-10"
            disabled={busy}
          >
            {busy ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Signing in
              </>
            ) : (
              <>
                Sign in
                <ArrowRight className="size-3.5" strokeWidth={1.8} />
              </>
            )}
          </Button>
        </form>
      </div>
    </Shell>
  )
}

function Pending({ email }: { email: string | null }) {
  return (
    <Shell>
      <div className="text-center">
        <span className="bg-accent text-foreground mx-auto grid size-10 place-items-center rounded-full">
          <MailCheck className="size-4" strokeWidth={1.8} />
        </span>
        <h1 className="mt-3.5 text-lg font-semibold tracking-tight">
          Verify your email first
        </h1>
        <p className="text-muted-foreground mt-1.5 text-[13px] leading-5">
          {email
            ? `Orlon sent a verification link to ${email}. Verify it, then reload this page.`
            : "Verify your Orlon email, then reload this page."}
        </p>
        <Button
          className="mt-5 h-10 w-full rounded-xl text-[13px]"
          onClick={() => window.location.reload()}
        >
          Reload
        </Button>
      </div>
    </Shell>
  )
}

function Denied({ gate }: { gate: AdminGateView }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const accountId = gate.user?.created ? String(gate.user.created) : ""
  const copyId = async () => {
    if (!accountId) return
    if (!(await copyText(accountId))) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }
  const useAnother = async () => {
    setBusy(true)
    try {
      await fetch("/api/orlon/account/logout", {
        method: "POST",
        headers: await csrfHeaders(),
      })
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const text =
    gate.reason === "owner_not_configured"
      ? "This console has no owner account configured yet. Add the immutable account ID below to ORLON_ADMIN_OWNER on the server, then restart."
      : gate.reason === "unverified"
        ? "Verify your Orlon email before opening the admin console."
        : gate.reason === "no_permissions"
          ? "Your access is granted, but no sections are selected yet. Ask the owner to choose what you can open."
          : gate.reason === "identity_unavailable"
            ? "Orlon didn’t return the immutable account ID needed to verify administrator access."
            : "This Orlon account doesn’t have access to the admin console."

  if (gate.reason !== "owner_not_configured") {
    return (
      <main className="orlon-app-shell bg-background text-foreground fixed inset-0 flex flex-col overflow-hidden">
        <TopLeftBrand />
        <div className="flex min-h-0 w-full flex-1 items-center justify-center overflow-y-auto px-5 py-8">
          <div className="text-center">
            <p className="text-sm font-medium text-foreground">
              You do not have access to console.
            </p>
            <div className="text-muted-foreground mt-3 flex items-center justify-center gap-4 text-xs">
              <button
                type="button"
                onClick={useAnother}
                disabled={busy}
                className="hover:text-foreground transition-colors"
              >
                {busy ? "Signing out…" : "Use another account"}
              </button>
              <span aria-hidden>·</span>
              <a
                href="https://orlon.org"
                className="hover:text-foreground transition-colors"
              >
                Open Orlon
              </a>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <Shell>
      <div>
        <div className="flex items-start gap-3">
          <span className="bg-accent text-foreground grid size-9 shrink-0 place-items-center rounded-full">
            <ShieldCheck className="size-4" strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight">
              {gate.reason === "owner_not_configured"
                ? "Finish setting up the console"
                : "Access is limited"}
            </h1>
            <p className="text-muted-foreground mt-1 text-[13px] leading-5">
              {text}
            </p>
          </div>
        </div>

        {gate.user && (
          <div className="border-border/60 bg-muted/25 mt-4 rounded-xl border px-3.5 py-3">
            <p className="text-[13px] font-medium">
              {gate.user.name || `@${gate.user.username}`}
            </p>
            <p className="text-muted-foreground text-xs">
              @{gate.user.username}
              {gate.user.email ? ` · ${gate.user.email}` : ""}
            </p>
            {accountId && (
              <div className="mt-2.5 flex items-center gap-2">
                <code className="bg-muted/70 text-foreground/85 rounded-md px-2 py-1 font-mono text-xs">
                  {accountId}
                </code>
                <button
                  type="button"
                  onClick={copyId}
                  aria-label="Copy account ID"
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring grid size-7 pointer-coarse:size-11 place-items-center rounded-md outline-none focus-visible:ring-[3px]"
                >
                  {copied ? (
                    <Check className="size-3.5" strokeWidth={2} />
                  ) : (
                    <Copy className="size-3.5" strokeWidth={1.8} />
                  )}
                </button>
                <span className="text-muted-foreground text-xs">
                  Account ID
                </span>
              </div>
            )}
          </div>
        )}

        <div className="mt-5 flex gap-2.5">
          <Button
            variant="outline"
            className="h-10 flex-1 rounded-xl text-xs"
            onClick={useAnother}
            disabled={busy}
          >
            {busy && <Loader2 className="size-3.5 animate-spin" />}
            Use another account
          </Button>
          <Button asChild className="h-10 flex-1 rounded-xl text-xs">
            <a href="https://orlon.org">
              Open Orlon
              <ExternalLink className="size-3.5" strokeWidth={1.8} />
            </a>
          </Button>
        </div>
      </div>
    </Shell>
  )
}

function MfaSetup({ home }: { username: string; home: string }) {
  const router = useRouter()
  const [setup, setSetup] = useState<{
    secret: string
    uri: string
  } | null>(null)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [recovery, setRecovery] = useState<string[] | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch("/api/admin/auth/mfa/setup", { method: "POST" })
      .then(async (response) => {
        const data = await response.json().catch(() => null)
        if (!response.ok) {
          if (data?.code === "use_account_mfa") {
            router.refresh()
            return
          }
          throw new Error(
            typeof data?.error === "string"
              ? data.error
              : "The authenticator setup couldn’t start."
          )
        }
        if (!cancelled) {
          setSetup({ secret: data.secret, uri: data.uri })
        }
      })
      .catch((caught) => {
        if (!cancelled) {
          setError(
            caught instanceof Error
              ? caught.message
              : "The authenticator setup couldn’t start."
          )
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const copy = async (value: string, key: string) => {
    if (!(await copyText(value))) {
      setError("Couldn’t copy that. Select it and copy it manually.")
      return
    }
    setError(null)
    setCopied(key)
    window.setTimeout(() => setCopied(null), 1500)
  }

  const enableInFlight = useRef(false)
  const enable = async (event?: React.FormEvent, value = code) => {
    event?.preventDefault()
    if (enableInFlight.current || value.length !== 6) return
    enableInFlight.current = true
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/admin/auth/mfa/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: value }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        if (data?.code === "use_account_mfa") {
          router.refresh()
          return
        }
        setError(
          typeof data?.error === "string"
            ? data.error
            : "That code didn’t match. Try again."
        )
        return
      }
      setRecovery(
        Array.isArray(data?.recoveryCodes)
          ? data.recoveryCodes.filter(
              (value: unknown): value is string => typeof value === "string"
            )
          : []
      )
    } catch {
      setError("The authenticator couldn’t be saved. Try again.")
    } finally {
      enableInFlight.current = false
      setBusy(false)
    }
  }

  if (recovery) {
    return (
      <Shell wide>
        <div className="animate-in fade-in-0">
          <h1 className="text-lg font-semibold tracking-tight">
            Save your recovery codes
          </h1>
          <p className="text-muted-foreground mt-1 text-[13px] leading-5">
            Each code works once if you lose your authenticator. They are shown
            only now.
          </p>
          <div className="bg-muted/35 border-border/60 mt-4 grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border p-3.5 font-mono text-xs">
            {recovery.map((value) => (
              <span key={value}>{value}</span>
            ))}
          </div>
          <div className="mt-4 flex gap-2.5">
            <Button
              variant="outline"
              className="h-10 flex-1 rounded-xl text-xs"
              onClick={() => copy(recovery.join("\n"), "all")}
            >
              {copied === "all" ? (
                <Check className="size-3.5" strokeWidth={2} />
              ) : (
                <Copy className="size-3.5" strokeWidth={1.8} />
              )}
              Copy all
            </Button>
            <Button
              className="h-10 flex-1 rounded-xl text-xs"
              onClick={() => window.location.assign(home)}
            >
              I saved them
              <ArrowRight className="size-3.5" strokeWidth={1.8} />
            </Button>
          </div>
        </div>
      </Shell>
    )
  }

  return (
    <Shell wide>
      <div>
        <div className="flex items-start gap-3">
          <span className="bg-accent text-foreground grid size-9 shrink-0 place-items-center rounded-full">
            <Smartphone className="size-4" strokeWidth={1.8} />
          </span>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              Secure your admin account
            </h1>
            <p className="text-muted-foreground mt-1 text-[13px] leading-5">
              Scan the QR code with an authenticator app, then enter the
              six-digit code. This is your Orlon account authenticator.
            </p>
          </div>
        </div>

        {busy && !setup && (
          <div className="text-muted-foreground mt-4 flex items-center gap-2 text-xs">
            <Loader2 className="size-3.5 animate-spin" />
            Preparing your authenticator…
          </div>
        )}

        {setup && (
          <>
            <div className="mt-5 flex justify-center">
              <div className="rounded-2xl bg-white p-3 shadow-xs">
                <QRCodeSVG
                  value={setup.uri}
                  size={156}
                  level="M"
                  marginSize={2}
                  bgColor="#ffffff"
                  fgColor="#111111"
                  title="Authenticator setup QR code"
                />
              </div>
            </div>
            <div className="border-border/60 bg-muted/25 mt-4 rounded-xl border p-3.5">
              <p className="text-muted-foreground text-xs">Setup key</p>
              <div className="mt-1 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate font-mono text-xs">
                  {setup.secret}
                </code>
                <button
                  type="button"
                  onClick={() => copy(setup.secret, "secret")}
                  aria-label="Copy setup key"
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring grid size-7 pointer-coarse:size-11 shrink-0 place-items-center rounded-md outline-none focus-visible:ring-[3px]"
                >
                  {copied === "secret" ? (
                    <Check className="size-3.5" strokeWidth={2} />
                  ) : (
                    <Copy className="size-3.5" strokeWidth={1.8} />
                  )}
                </button>
              </div>
              <a
                href={setup.uri}
                className="text-muted-foreground hover:text-foreground mt-2 inline-flex items-center gap-1.5 text-xs font-medium underline-offset-4 hover:underline"
              >
                <Smartphone className="size-3.5" strokeWidth={1.8} />
                Open in authenticator
              </a>
            </div>

            <form onSubmit={enable} className="mt-4">
              <Label htmlFor="mfa-setup-code" className="sr-only">
                Authenticator code
              </Label>
              <OneTimeCode
                value={code}
                onChange={(next) => {
                  setCode(next)
                  if (next) setError(null)
                }}
                onComplete={(next) => void enable(undefined, next)}
                status={error ? "error" : "idle"}
                disabled={busy}
                autoFocus
                ariaLabel="Authenticator code"
                inputId="mfa-setup-code"
              />
              <p
                role={error ? "alert" : undefined}
                className="text-destructive mt-2 min-h-4 text-xs leading-4"
              >
                {error}
              </p>
              <Button
                type="submit"
                className="mt-1 h-10 w-full rounded-xl text-[13px]"
                disabled={busy || code.length !== 6}
              >
                {busy ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <KeyRound className="size-3.5" strokeWidth={1.8} />
                )}
                Enable authenticator
              </Button>
            </form>
          </>
        )}

        {!busy && !setup && error && (
          <Notice tone="danger">
            {error}{" "}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="underline underline-offset-4"
            >
              Try again
            </button>
          </Notice>
        )}
      </div>
    </Shell>
  )
}

function MfaVerify({
  recoveryRemaining = 0,
  mfaSource,
  home,
}: {
  recoveryRemaining?: number
  mfaSource?: AdminGateView["mfaSource"]
  home: string
}) {
  const router = useRouter()
  const [code, setCode] = useState("")
  const [recovery, setRecovery] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false)

  const verifyCode = async (value: string) => {
    if (inFlight.current) return
    if (!recovery && value.length !== 6) return
    if (recovery && value.replace(/[^A-Za-z0-9]/g, "").length < 8) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/admin/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: value, recovery }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        // The page and this request can disagree while an account
        // authenticator is being enrolled. Let the server choose setup or
        // verification again instead of leaving a dead-end error.
        if (response.status === 409) {
          router.refresh()
          return
        }
        if (data?.code === "admin_mfa_invalid" || data?.code === "admin_mfa_replayed") {
          setCode("")
          requestAnimationFrame(() => document.getElementById("mfa-code")?.focus())
        }
        setError(
          typeof data?.error === "string"
            ? data.error
            : "That code didn’t match. Try again."
        )
        return
      }
      // Do not rely on a client refresh: the server gate reads the new
      // session cookie, and a full load is what makes it visible everywhere.
      window.location.assign(home)
    } catch {
      setError("The code couldn’t be checked. Try again.")
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const verify = (event: React.FormEvent) => {
    event.preventDefault()
    void verifyCode(code)
  }

  const useAnother = async () => {
    setBusy(true)
    try {
      await fetch("/api/admin/auth/sign-out", { method: "POST" })
      await fetch("/api/orlon/account/logout", {
        method: "POST",
        headers: await csrfHeaders(),
      })
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <div>
        <div className="flex items-start gap-3">
          <span className="bg-accent text-foreground grid size-9 shrink-0 place-items-center rounded-full">
            <ShieldCheck className="size-4" strokeWidth={1.8} />
          </span>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              {recovery
                ? "Use a recovery code"
                : "Enter your authenticator code"}
            </h1>
            <p className="text-muted-foreground mt-1 text-[13px] leading-5">
              {recovery
                ? `One code works once. ${recoveryRemaining} remaining.`
                : mfaSource === "account"
                  ? "Use the current six-digit code from the Orlon account entry in your authenticator app."
                  : "Use the current code from your Orlon Admin or Orlon account authenticator."}
            </p>
          </div>
        </div>

        <form onSubmit={verify} className="mt-5">
          <Label htmlFor="mfa-code" className="sr-only">
            {recovery ? "Recovery code" : "Authenticator code"}
          </Label>
          {recovery ? (
            <Input
              id="mfa-code"
              inputMode="text"
              autoComplete="one-time-code"
              autoFocus
              value={code}
              onChange={(event) => {
                setCode(
                  event.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9-]/g, "")
                    .slice(0, 11)
                )
                setError(null)
              }}
              placeholder="XXXXX-XXXXX"
              className="h-11 rounded-xl text-center font-mono text-[18px] tracking-[0.12em]"
              disabled={busy}
            />
          ) : (
            <OneTimeCode
              value={code}
              onChange={(next) => {
                setCode(next)
                if (next) setError(null)
              }}
              onComplete={(next) => void verifyCode(next)}
              status={error ? "error" : "idle"}
              disabled={busy}
              autoFocus
              ariaLabel="Authenticator code"
              inputId="mfa-code"
            />
          )}
          <p
            role={error ? "alert" : undefined}
            className="text-destructive mt-2 min-h-4 text-xs leading-4"
          >
            {error}
          </p>
          <Button
            type="submit"
            className="mt-1 h-10 w-full rounded-xl text-[13px] font-medium"
            disabled={
              busy ||
              (recovery
                ? code.replace(/[^A-Za-z0-9]/g, "").length < 8
                : code.length !== 6)
            }
          >
            {busy ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <LockKeyhole className="size-3.5" strokeWidth={1.8} />
            )}
            Open console
          </Button>
        </form>

        <div className="border-border/50 mt-4 flex items-center justify-between border-t pt-3.5 text-xs">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setRecovery((value) => !value)
              setCode("")
              setError(null)
            }}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            {recovery ? "Use authenticator instead" : "Use a recovery code"}
          </button>
          <button
            type="button"
            onClick={useAnother}
            disabled={busy}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            Use another account
          </button>
        </div>
      </div>
    </Shell>
  )
}

function Unsure() {
  return (
    <Shell>
      <div className="text-center">
        <span className="bg-accent text-foreground mx-auto grid size-10 place-items-center rounded-full">
          <CircleAlert className="size-4" strokeWidth={1.8} />
        </span>
        <h1 className="mt-3.5 text-lg font-semibold tracking-tight">
          Orlon didn’t answer
        </h1>
        <p className="text-muted-foreground mt-1.5 text-[13px] leading-5">
          Your session couldn’t be confirmed. Nothing has been changed.
        </p>
        <Button
          className="mt-5 h-10 w-full rounded-xl text-[13px]"
          onClick={() => window.location.reload()}
        >
          Try again
        </Button>
      </div>
    </Shell>
  )
}

export function AdminAccessGate({
  gate,
  initialGoogle,
}: {
  gate: AdminGateView
  initialGoogle?: GoogleAvailability
}) {
  if (gate.state === "signedOut") {
    return <SignIn home={gate.home} initialGoogle={initialGoogle} />
  }
  if (gate.state === "pending")
    return <Pending email={gate.user?.email ?? null} />
  if (gate.state === "unsure") return <Unsure />
  if (gate.state === "denied") return <Denied gate={gate} />
  if (gate.state === "mfa_setup")
    return (
      <MfaSetup
        username={gate.user?.username ?? "this account"}
        home={gate.home}
      />
    )
  return (
    <MfaVerify
      recoveryRemaining={gate.recoveryRemaining}
      mfaSource={gate.mfaSource}
      home={gate.home}
    />
  )
}
