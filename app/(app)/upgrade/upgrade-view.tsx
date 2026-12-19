"use client"

import {
  OrlonAuthDialog,
  type AuthMode,
} from "@/app/components/layout/account/orlon-auth-dialog"
import {
  SETTINGS_ACTION,
  SETTINGS_CARD,
} from "@/app/components/layout/settings/account/shared"
import { Button } from "@/components/ui/button"
import {
  PLAN_LABELS,
  useOrlonAccount,
  useOrlonPlans,
  type OrlonPlan,
  type OrlonPlanInfo,
  type OrlonPlans,
} from "@/lib/orlon/account-provider"
import {
  hasActiveKoFiMembership,
  KOFI_ACCOUNT_URL,
  koFiBillingOf,
} from "@/lib/orlon/billing"
import {
  choosePrimaryPlanId,
  PLAN_RANK,
  planAction,
  planIsUpgrade,
  type PlanAction,
} from "@/lib/orlon/plan-actions"
import { buildComparison, type CompareCell } from "@/lib/orlon/plan-compare"
import { cn } from "@/lib/utils"
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Copy,
  Loader2,
} from "lucide-react"
import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { BillingEmailDialog } from "./billing-email-dialog"

const INHERITED = /^everything in /i

type PendingCheckout = {
  state: "waiting" | "delayed"
  plan: OrlonPlan
  owner: string
  since: number
}

type Checkout =
  | { state: "idle" }
  | PendingCheckout
  | { state: "active"; plan: OrlonPlan; owner: string }

const POLL_MS = 6000
const PATIENCE_MS = 3 * 60_000
const CHECKOUT_KEY = "orlon-kofi-checkout"
const CHECKOUT_MAX_AGE = 24 * 60 * 60_000
const ownerOf = (user: { username: string; created: number | null }) =>
  `${user.username}:${user.created ?? ""}`

function storedCheckout(owner: string): PendingCheckout | null {
  try {
    const attempt = JSON.parse(sessionStorage.getItem(CHECKOUT_KEY) ?? "null")
    const now = Date.now()
    if (
      attempt?.owner !== owner ||
      (attempt.plan !== "plus" && attempt.plan !== "pro") ||
      !Number.isFinite(attempt.since) ||
      attempt.since > now ||
      now - attempt.since >= CHECKOUT_MAX_AGE
    )
      return null
    return {
      state: now - attempt.since > PATIENCE_MS ? "delayed" : "waiting",
      owner,
      plan: attempt.plan,
      since: attempt.since,
    }
  } catch {
    return null
  }
}

function Expand({
  open,
  children,
}: {
  open: boolean
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(
        "ease-standard grid transition-[grid-template-rows,opacity] duration-(--duration-dropdown) motion-reduce:transition-none",
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      )}
      inert={!open}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  )
}

function CellValue({
  value,
  className,
}: {
  value: CompareCell
  className?: string
}) {
  if (value === true) {
    return (
      <Check
        className={cn("text-foreground/80 size-4", className)}
        strokeWidth={1.8}
        aria-label="Included"
      />
    )
  }
  if (value === false) {
    return (
      <span
        className={cn("text-muted-foreground/70", className)}
        aria-label="Not included"
      >
        –
      </span>
    )
  }
  return <span className={className}>{value}</span>
}

const BUTTON_BASE = cn(SETTINGS_ACTION, "w-full whitespace-normal")
const PLAN_GRID =
  "mt-6 grid gap-3 @min-[28rem]/upgrade:grid-cols-2 @min-[55rem]/upgrade:grid-cols-3"

function planPrice(plan: OrlonPlanInfo) {
  return plan.price ? `$${plan.price}` : plan.id === "free" ? "$0" : null
}

function PlanActionButton({
  action,
  onAuth,
  onCheckout,
}: {
  action: PlanAction
  onAuth: (mode: AuthMode) => void
  onCheckout: () => boolean
}) {
  if (action.kind === "loading") {
    return (
      <div
        className="bg-muted/60 skeleton-in h-9 w-full rounded-lg"
        aria-hidden
      />
    )
  }

  if (action.kind === "current") {
    return (
      <Button
        variant="outline"
        className={BUTTON_BASE}
        disabled
        aria-current="true"
      >
        {action.label}
      </Button>
    )
  }

  if (action.kind === "included") {
    return (
      <Button variant="outline" className={BUTTON_BASE} disabled>
        <Check className="size-3.5" strokeWidth={1.8} aria-hidden />
        {action.label}
      </Button>
    )
  }

  if (action.kind === "unavailable") {
    return (
      <Button variant="outline" className={BUTTON_BASE} disabled>
        {action.label}
      </Button>
    )
  }

  if (action.kind === "manage") {
    if (!action.href) {
      return (
        <Button variant="outline" className={BUTTON_BASE} disabled>
          {action.label}
        </Button>
      )
    }
    return (
      <Button variant="outline" className={BUTTON_BASE} asChild>
        <a
          href={action.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${action.label}, opens in a new tab`}
        >
          {action.label}
        </a>
      </Button>
    )
  }

  if (action.kind === "signup" || action.kind === "signin") {
    return (
      <Button
        variant={action.primary ? "default" : "outline"}
        className={cn(
          BUTTON_BASE,
          !action.primary && "bg-muted/45 hover:bg-muted/75 border-border/80"
        )}
        onClick={() => onAuth(action.kind === "signup" ? "signup" : "login")}
      >
        {action.label}
      </Button>
    )
  }

  return (
    <Button
      variant={action.primary ? "default" : "outline"}
      className={cn(
        BUTTON_BASE,
        !action.primary && "bg-muted/45 hover:bg-muted/75 border-border/80"
      )}
      asChild
      aria-busy={action.pending || undefined}
    >
      <a
        href={action.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${action.label} on Ko-fi, opens in a new tab`}
        onClick={(event) => {
          if (!onCheckout()) event.preventDefault()
        }}
      >
        {action.pending && (
          <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
        )}
        {action.label}
      </a>
    </Button>
  )
}

const FAQ = [
  {
    q: "How do I pay?",
    a: "Paid plans are monthly memberships on Ko-fi. You pay there, and Orlon turns your plan on as soon as Ko-fi confirms the payment.",
  },
  {
    q: "How long does it take to activate?",
    a: "This page checks with Orlon when you return from Ko-fi. If the payment is delayed, check again from this page.",
  },
  {
    q: "Which email should I use on Ko-fi?",
    a: "The email on your Orlon account. That's how a payment is matched to you. If you pay with a different email, link it first.",
  },
  {
    q: "How do I change or cancel my plan?",
    a: "Change or cancel in Ko-fi Account & Billing. You keep access through the paid period shown in Orlon Settings.",
  },
]

export function UpgradeView({
  initialPlans = null,
}: {
  initialPlans?: OrlonPlans | null
}) {
  const { account, isInitializing, refresh, verify } = useOrlonAccount()
  const { data, isLoading, isError, isFetching, refetch } = useOrlonPlans(
    true,
    initialPlans
  )
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const [billingOpen, setBillingOpen] = useState(false)
  const [sendingVerify, setSendingVerify] = useState(false)
  const [verifyError, setVerifyError] = useState<string | null>(null)
  const [compareOpen, setCompareOpen] = useState(true)
  const [comparePlan, setComparePlan] = useState<string | null>(null)
  const [faqOpen, setFaqOpen] = useState<number | null>(null)
  const [checkout, setCheckout] = useState<Checkout>({ state: "idle" })
  const [copied, setCopied] = useState(false)
  const lastOpen = useRef(0)
  const checking = useRef(false)
  const checkoutRef = useRef(checkout)
  const setCheckoutState = useCallback((next: Checkout) => {
    checkoutRef.current = next
    setCheckout(next)
    try {
      if (next.state === "waiting" || next.state === "delayed") {
        sessionStorage.setItem(CHECKOUT_KEY, JSON.stringify(next))
      } else {
        sessionStorage.removeItem(CHECKOUT_KEY)
      }
    } catch {
      // The current page can still check without browser storage.
    }
  }, [])

  const signedIn = account.state === "signedIn"
  const user = signedIn ? account.user : null
  const billing = user ? koFiBillingOf(user) : null
  // Status alone is not enough: an "active" record whose `until` has passed
  // is an expired membership.
  const paidMembership = user ? hasActiveKoFiMembership(user) : false
  const expiredMembership = billing?.status === "expired"
  const manageUrl = data?.manageUrl ?? (billing ? KOFI_ACCOUNT_URL : null)
  const checkoutOwner = user ? ownerOf(user) : null
  useEffect(() => {
    if (!checkoutOwner || checkoutRef.current.state !== "idle") return
    const timer = window.setTimeout(() => {
      if (checkoutRef.current.state !== "idle") return
      const saved = storedCheckout(checkoutOwner)
      if (saved) setCheckoutState(saved)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [checkoutOwner, setCheckoutState])
  // An expired membership means the account is effectively on Free.
  const currentPlan = user
    ? user.planStatus === "expired"
      ? "free"
      : (user.plan ?? null)
    : null

  // Unconfirmed plan stays null (rendered as loading/unknown), never
  // guessed as Free — see plan-actions.
  const effectiveCurrentPlan = currentPlan
  const plans = useMemo(() => data?.plans ?? [], [data])
  const comparison = useMemo(() => buildComparison(plans), [plans])
  const primaryPlanId = useMemo(
    () =>
      choosePrimaryPlanId(plans, {
        signedIn,
        currentPlan,
        planStatus: user?.planStatus ?? null,
        lapsedPlan: user?.planLapsed ?? null,
      }),
    [plans, signedIn, currentPlan, user?.planStatus, user?.planLapsed]
  )
  const pendingPlan =
    (checkout.state === "waiting" || checkout.state === "delayed") &&
    checkout.owner === checkoutOwner &&
    plans.some((plan) => plan.id === checkout.plan)
      ? checkout.plan
      : null

  // The phone comparison shows one plan at a time. Start on the plan they
  // lapsed from, then their current plan, then the recommended one.
  const compareDefault =
    user?.planStatus === "expired" &&
    user.planLapsed &&
    plans.some((p) => p.id === user.planLapsed)
      ? user.planLapsed
      : effectiveCurrentPlan
  const comparePlanId =
    (comparePlan && plans.some((p) => p.id === comparePlan)
      ? comparePlan
      : null) ??
    (compareDefault && plans.some((p) => p.id === compareDefault)
      ? compareDefault
      : null) ??
    plans.find((p) => p.id === "plus")?.id ??
    plans[0]?.id ??
    null
  const comparePlanInfo = plans.find((p) => p.id === comparePlanId) ?? null
  const comparePlanIndex = plans.findIndex((p) => p.id === comparePlanId)
  // The table follows the catalog, so a missing tier leaves no empty column.
  const compareColumns = {
    gridTemplateColumns: `1.6fr repeat(${plans.length}, minmax(0, 1fr))`,
  }

  // Poll Orlon (never Ko-fi) while a checkout is pending; activation is
  // only shown once the server reports the new plan.
  const check = useCallback(async () => {
    const current = checkoutRef.current
    if (current.state !== "waiting" && current.state !== "delayed") return
    if (checking.current) return
    checking.current = true
    try {
      const next = await refresh()
      // Dismissing, switching plans or starting over while the request was
      // in flight must not bring back a banner the person already closed.
      const still = checkoutRef.current
      if (
        still.state !== current.state ||
        still.plan !== current.plan ||
        still.owner !== current.owner ||
        still.since !== current.since
      ) {
        return
      }
      const billing =
        next.state === "signedIn" && ownerOf(next.user) === current.owner
          ? koFiBillingOf(next.user)
          : null
      if (
        billing &&
        hasActiveKoFiMembership(next.state === "signedIn" ? next.user : null) &&
        PLAN_RANK[billing.plan] >= PLAN_RANK[current.plan]
      ) {
        setCheckoutState({
          state: "active",
          plan: billing.plan,
          owner: current.owner,
        })
      }
    } catch {
      // A network hiccup is not an activation. Keep waiting (or delayed).
    } finally {
      checking.current = false
    }
  }, [refresh, setCheckoutState])

  useEffect(() => {
    if (
      (checkout.state !== "waiting" && checkout.state !== "delayed") ||
      !pendingPlan
    )
      return
    const onFocus = () => {
      if (!document.hidden) void check()
    }
    onFocus()
    const timer =
      checkout.state === "waiting"
        ? window.setInterval(() => {
            if (document.hidden) return
            if (Date.now() - checkout.since > PATIENCE_MS) {
              setCheckoutState({ ...checkout, state: "delayed" })
            } else {
              void check()
            }
          }, POLL_MS)
        : undefined
    window.addEventListener("focus", onFocus)
    document.addEventListener("visibilitychange", onFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", onFocus)
      document.removeEventListener("visibilitychange", onFocus)
    }
  }, [checkout, pendingPlan, check, setCheckoutState])

  /* eslint-disable react-hooks/purity -- checked in the click handler, never during render */
  const startCheckout = (plan: OrlonPlan) => {
    // Only an upgrade can be bought here. Lower tiers are managed on Ko-fi.
    // A null current plan means Orlon could not confirm it: never risk a
    // duplicate purchase for someone who may already be on a paid plan.
    if (
      !checkoutOwner ||
      currentPlan === null ||
      !planIsUpgrade(plan, currentPlan)
    )
      return false
    const current = checkoutRef.current
    // Reopening the same waiting checkout is allowed, but must not restart
    // its patience timer.
    const reopening =
      current.state === "waiting" &&
      current.plan === plan &&
      current.owner === checkoutOwner
    // Guard against double clicks opening several Ko-fi tabs.
    if (Date.now() - lastOpen.current < 2000) return false
    lastOpen.current = Date.now()
    if (!reopening) {
      setCheckoutState({
        state: "waiting",
        plan,
        owner: checkoutOwner,
        since: Date.now(),
      })
    }
    return true
  }
  /* eslint-enable react-hooks/purity */

  const copyEmail = async () => {
    if (!user?.email) return
    try {
      await navigator.clipboard.writeText(user.email)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard unavailable; the email stays visible to copy by hand.
    }
  }

  const needsEmailVerification = Boolean(
    user?.email &&
      user.membershipEmailVerificationAvailable &&
      !user.membershipEmailVerified
  )

  const sendEmailCode = async () => {
    if (!user?.email || sendingVerify) return
    setSendingVerify(true)
    setVerifyError(null)
    try {
      await verify("send")
      setAuthMode("verify")
    } catch (caught) {
      setVerifyError(
        caught instanceof Error
          ? caught.message
          : "Couldn't send a code. Try again."
      )
    } finally {
      setSendingVerify(false)
    }
  }

  const actionState = {
    signedIn,
    initializing: isInitializing,
    currentPlan,
    planStatus: user?.planStatus ?? null,
    lapsedPlan: user?.planLapsed ?? null,
    manageUrl,
    primaryPlanId,
    pendingPlan,
    planSource: user?.planSource ?? null,
    billing,
  }

  const banner =
    checkout.state === "waiting" && pendingPlan ? (
      <>
        <Loader2
          className="text-muted-icon mt-0.5 size-3.5 shrink-0 animate-spin"
          strokeWidth={1.8}
        />
        <span>
          Waiting for Ko-fi to confirm your{" "}
          {PLAN_LABELS[checkout.plan as keyof typeof PLAN_LABELS] ?? "plan"}{" "}
          payment. This page updates on its own.
        </span>
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring ml-auto inline-flex min-h-8 shrink-0 items-center rounded-full px-2 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11"
          onClick={() => setCheckoutState({ state: "idle" })}
        >
          Dismiss
        </button>
      </>
    ) : checkout.state === "active" && checkout.owner === checkoutOwner ? (
      <>
        <CircleCheck className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} />
        <span>
          {PLAN_LABELS[checkout.plan as keyof typeof PLAN_LABELS] ??
            "Your plan"}{" "}
          payment confirmed by Ko-fi.
        </span>
        <Link
          href="/"
          className="text-foreground focus-visible:ring-ring ml-auto inline-flex min-h-8 shrink-0 items-center rounded-full px-2 text-xs underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] pointer-coarse:min-h-11"
        >
          Start chatting
        </Link>
      </>
    ) : checkout.state === "delayed" && pendingPlan ? (
      <>
        <CircleAlert
          className="text-warning mt-0.5 size-3.5 shrink-0"
          strokeWidth={1.8}
        />
        <span>
          Ko-fi hasn&apos;t confirmed your{" "}
          {PLAN_LABELS[checkout.plan as keyof typeof PLAN_LABELS] ?? "plan"}{" "}
          payment yet. If you completed it, your plan updates automatically once
          it does.
        </span>
        <button
          type="button"
          className="text-foreground focus-visible:ring-ring ml-auto inline-flex min-h-8 shrink-0 items-center rounded-full px-2 text-xs underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] pointer-coarse:min-h-11"
          onClick={() => {
            setCheckoutState({
              ...checkout,
              state: "waiting",
              since: Date.now(),
            })
          }}
        >
          Check again
        </button>
      </>
    ) : null

  function formatPerk(perk: string): string {
    if (/^even longer answers$/i.test(perk))
      return "Extended context & detailed answers"
    if (/^longer answers$/i.test(perk)) return "Longer, structured answers"
    return perk
  }

  return (
    <div className="bg-background text-foreground w-full">
      <section
        aria-labelledby="upgrade-title"
        className="@container/upgrade mx-auto w-full max-w-[1200px] px-4 pt-[calc(var(--spacing-app-header)+env(safe-area-inset-top)+0.75rem)] pb-[calc(3rem+env(safe-area-inset-bottom))] md:px-6 md:pt-[calc(var(--spacing-app-header)+1.25rem)]"
      >
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1
              id="upgrade-title"
              className="text-2xl leading-tight font-semibold tracking-tight md:text-[32px]"
            >
              Plans and pricing
            </h1>
            <p className="text-muted-foreground mt-1.5 text-sm leading-5">
              Compare access to Chat, Code, Research, and creative tools.
            </p>
          </div>
          {plans.length > 0 && comparison.length > 0 && (
            <Button variant="outline" className={SETTINGS_ACTION} asChild>
              <a href="#compare-plans" onClick={() => setCompareOpen(true)}>
                Compare plans
              </a>
            </Button>
          )}
        </header>

        <div aria-live="polite">
          {banner && (
            <div
              role="status"
              className={cn(
                SETTINGS_CARD,
                "mt-4 flex items-start gap-2.5 p-3 text-sm"
              )}
            >
              {banner}
            </div>
          )}
          {expiredMembership && !banner && (
            <div
              className={cn(
                SETTINGS_CARD,
                "mt-4 flex items-start gap-2.5 p-3 text-sm"
              )}
            >
              <CircleAlert
                className="text-warning mt-0.5 size-4 shrink-0"
                strokeWidth={1.8}
              />
              <p>
                Your {PLAN_LABELS[billing.plan]} membership has ended.{" "}
                <a
                  href={manageUrl ?? KOFI_ACCOUNT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-foreground focus-visible:ring-ring rounded-lg underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-[3px]"
                >
                  Renew on Ko-fi
                </a>
              </p>
            </div>
          )}
        </div>

        {isLoading ? (
          // Card-shaped placeholders: a slow catalog never reads as a gap.
          <div className={PLAN_GRID} role="status" aria-label="Loading plans">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={cn(SETTINGS_CARD, "skeleton-in p-4 xl:p-5")}
              >
                <div className="flex items-center gap-2.5">
                  <div className="bg-muted size-7 rounded-lg" />
                  <div className="bg-muted h-3.5 w-14 rounded" />
                </div>
                <div className="bg-muted mt-3 h-3 w-4/5 rounded" />
                <div className="bg-muted mt-4 h-7 w-24 rounded-md" />
                <div className="bg-muted mt-3 h-9 w-full rounded-lg" />
                <div className="border-border/60 mt-4 flex flex-col gap-2 border-t pt-4">
                  {["w-[72%]", "w-[88%]", "w-[64%]", "w-[80%]", "w-[58%]"].map(
                    (width, j) => (
                      <div
                        key={j}
                        className={cn("bg-muted h-3 rounded", width)}
                      />
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : plans.length === 0 ? (
          <div
            className={cn(
              SETTINGS_CARD,
              "mt-6 flex flex-col items-center justify-center rounded-2xl border border-black/[0.08] px-6 py-12 text-center shadow-[inset_0_1px_0_rgb(255_255_255/0.4)] dark:border-white/[0.1] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]"
            )}
          >
            <span className="bg-muted/70 text-muted-foreground border-border/60 grid size-10 place-items-center rounded-full border">
              <CircleAlert className="size-4.5" strokeWidth={1.8} />
            </span>
            <p className="mt-3 text-sm font-medium">
              {isError
                ? "Plans couldn\u2019t be loaded."
                : "No plans are available right now."}
            </p>
            <p className="text-muted-foreground mt-1 max-w-sm text-[13px]">
              {isError
                ? "Check your connection and try again."
                : "Try again in a moment."}
            </p>
            <Button
              variant="outline"
              className={cn(SETTINGS_ACTION, "mt-4 rounded-full px-5")}
              onClick={() => void refetch()}
              disabled={isFetching}
              aria-busy={isFetching || undefined}
            >
              {isFetching && (
                <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
              )}
              Try again
            </Button>
          </div>
        ) : (
          <div className={PLAN_GRID}>
            {plans.map((plan) => {
              const recommended = plan.id === "plus" && primaryPlanId === "plus"
              const isCurrent = plan.id === effectiveCurrentPlan
              const action = planAction(plan, actionState)
              const price = planPrice(plan)
              const inherited = plan.perks.find((perk) => INHERITED.test(perk))
              const perks = plan.perks.filter((perk) => !INHERITED.test(perk))
              return (
                <section
                  key={plan.id}
                  aria-labelledby={`plan-${plan.id}`}
                  className={cn(
                    SETTINGS_CARD,
                    "flex min-w-0 flex-col rounded-2xl border p-5 transition-[border-color,box-shadow] duration-(--duration-hover) xl:p-5",
                    recommended && !isCurrent
                      ? "bg-card border-black/[0.18] shadow-[inset_0_1px_0_rgb(255_255_255/0.65),0_14px_34px_-16px_rgb(0_0_0/0.14)] dark:border-white/[0.2] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_18px_42px_-16px_rgb(0_0_0/0.72)]"
                      : isCurrent
                        ? "border-foreground/25 dark:border-white/[0.22]"
                        : "border-black/[0.08] shadow-[inset_0_1px_0_rgb(255_255_255/0.4)] hover:border-black/[0.14] dark:border-white/[0.09] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.055)] dark:hover:border-white/[0.16]"
                  )}
                >
                  <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <h2
                      id={`plan-${plan.id}`}
                      className="min-w-0 text-base leading-5 font-semibold tracking-tight wrap-anywhere"
                    >
                      {plan.name}
                    </h2>
                    {isCurrent ? (
                      <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] leading-4 font-medium text-emerald-700 dark:text-emerald-400">
                        Current
                      </span>
                    ) : recommended ? (
                      <span className="text-foreground rounded-full border border-black/[0.08] bg-black/[0.04] px-2.5 py-0.5 text-[11px] leading-4 font-medium dark:border-white/[0.14] dark:bg-white/[0.08]">
                        Recommended
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-3 flex min-h-9 flex-wrap items-baseline gap-x-1.5">
                    <span
                      className={cn(
                        "font-semibold tabular-nums",
                        price
                          ? "text-[32px] leading-9 tracking-tight"
                          : "text-base leading-9"
                      )}
                    >
                      {price ?? "Price unavailable"}
                    </span>
                    {price && (
                      <span className="text-muted-foreground text-xs">
                        {plan.id === "free"
                          ? "forever"
                          : `/ ${data?.period ?? "month"}`}
                      </span>
                    )}
                  </p>
                  <p className="text-muted-foreground mt-2 min-h-9 text-sm leading-5 text-pretty @min-[28rem]/upgrade:min-h-12">
                    {plan.tagline}
                  </p>
                  <div className="mt-4">
                    <PlanActionButton
                      action={action}
                      onAuth={setAuthMode}
                      onCheckout={() => startCheckout(plan.id)}
                    />
                  </div>
                  <div className="border-border/60 mt-5 flex flex-1 flex-col border-t pt-4">
                    {inherited && (
                      <p className="text-muted-foreground mb-2.5 text-xs leading-5">
                        {inherited}
                      </p>
                    )}
                    <ul className="flex flex-col gap-2">
                      {perks.map((perk) => (
                        <li
                          key={perk}
                          className="flex gap-2 text-[13px] leading-[18px]"
                        >
                          <Check
                            className="text-muted-icon mt-0.5 size-3.5 shrink-0"
                            strokeWidth={1.8}
                          />
                          <span className="text-pretty">
                            {formatPerk(perk)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              )
            })}
          </div>
        )}

        {signedIn && data?.kofi && (
          <div className={cn(SETTINGS_CARD, "mt-5 grid gap-2.5 p-4 text-sm")}>
            {user?.email ? (
              <p className="text-muted-foreground">
                {paidMembership ? (
                  user.membershipEmailVerified ? (
                    <>
                      Your Ko-fi membership uses{" "}
                      <span className="text-foreground break-words">
                        {user.email}
                      </span>
                      . Payments and renewals reach this account automatically.
                    </>
                  ) : user.membershipEmailVerificationAvailable ? (
                    <>
                      Your plan is active. Verify{" "}
                      <span className="text-foreground break-words">
                        {user.email}
                      </span>{" "}
                      so renewals and future payments reach this account
                      automatically.
                    </>
                  ) : (
                    <>
                      Your plan is active. Contact support to verify{" "}
                      <span className="text-foreground break-words">
                        {user.email}
                      </span>{" "}
                      so renewals reach this account automatically.
                    </>
                  )
                ) : !user.membershipEmailVerified ? (
                  user.membershipEmailVerificationAvailable ? (
                    <>
                      Ko-fi payments to{" "}
                      <span className="text-foreground break-words">
                        {user.email}
                      </span>{" "}
                      wait until you verify this email. Verify it and your plan
                      turns on automatically, usually within a minute.
                    </>
                  ) : (
                    <>
                      Ko-fi payments to{" "}
                      <span className="text-foreground break-words">
                        {user.email}
                      </span>{" "}
                      can’t be matched until this email is verified. Contact
                      support to verify it.
                    </>
                  )
                ) : expiredMembership ? (
                  <>
                    Renew on Ko-fi with{" "}
                    <span className="text-foreground break-words">
                      {user.email}
                    </span>{" "}
                    and your plan turns on automatically.
                  </>
                ) : (
                  <>
                    You&apos;ll pay on Ko-fi. Use{" "}
                    <span className="text-foreground break-words">
                      {user.email}
                    </span>{" "}
                    there and your plan turns on automatically, usually within a
                    minute.
                  </>
                )}
              </p>
            ) : (
              <p className="text-muted-foreground">
                {paidMembership
                  ? "Use the same email as your Orlon account on Ko-fi so payments and renewals reach this account."
                  : expiredMembership
                    ? "Use the same email as your Orlon account when you renew on Ko-fi."
                    : "Use the same email as your Orlon account when you pay on Ko-fi."}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {user?.email && (
                <button
                  type="button"
                  onClick={copyEmail}
                  className="bg-accent hover:bg-selected text-foreground focus-visible:ring-ring inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11"
                >
                  {copied ? (
                    <Check className="size-3.5" strokeWidth={2} />
                  ) : (
                    <Copy className="size-3.5" strokeWidth={1.8} />
                  )}
                  {copied ? "Copied" : "Copy email"}
                </button>
              )}
              {needsEmailVerification && (
                <button
                  type="button"
                  onClick={() => void sendEmailCode()}
                  disabled={sendingVerify}
                  aria-busy={sendingVerify || undefined}
                  className="bg-accent hover:bg-selected text-foreground focus-visible:ring-ring inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] disabled:opacity-60 pointer-coarse:min-h-11"
                >
                  {sendingVerify && (
                    <Loader2
                      className="size-3.5 animate-spin"
                      strokeWidth={2}
                    />
                  )}
                  {sendingVerify ? "Sending code…" : "Verify email"}
                </button>
              )}
              {user?.membershipEmailVerificationAvailable &&
                user.membershipEmailVerified && (
                  <button
                    type="button"
                    onClick={() => setBillingOpen(true)}
                    className="bg-accent hover:bg-selected text-foreground focus-visible:ring-ring inline-flex min-h-8 items-center rounded-full px-2.5 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11"
                  >
                    Change linked email
                  </button>
                )}
              {manageUrl && billing && (
                <a
                  href={manageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-8 items-center gap-1 rounded-full px-2 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11"
                >
                  Manage membership
                  <ArrowUpRight className="size-3.5" strokeWidth={1.8} />
                </a>
              )}
            </div>
            {verifyError && (
              <p role="alert" className="text-destructive text-xs leading-5">
                {verifyError}
              </p>
            )}
            {user?.membershipEmailVerified && (
              <p className="text-muted-foreground text-xs">
                Your email is verified, so payments sent to it reach this
                account automatically.
              </p>
            )}
          </div>
        )}

        {plans.length > 0 && comparison.length > 0 && (
          <section id="compare-plans" className="mt-8 scroll-mt-24 md:mt-10">
            <h2 className="text-base font-semibold tracking-tight">
              Compare plans
            </h2>
            <div
              className={cn(
                SETTINGS_CARD,
                "mt-3 overflow-hidden rounded-2xl border-black/[0.08] shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] dark:border-white/[0.1] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]"
              )}
            >
              <button
                type="button"
                aria-expanded={compareOpen}
                aria-controls="plan-comparison"
                onClick={() => setCompareOpen((v) => !v)}
                className="hover:bg-accent active:bg-selected focus-visible:ring-ring flex w-full items-center gap-2 px-4 py-3 text-left text-[13px] font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-inset pointer-coarse:min-h-11"
              >
                {compareOpen ? "Hide full comparison" : "Show full comparison"}
                <ChevronDown
                  className={cn(
                    "text-muted-icon ease-standard ml-auto size-4 shrink-0 transition-transform duration-(--duration-dropdown)",
                    compareOpen && "rotate-180"
                  )}
                  strokeWidth={1.8}
                />
              </button>
              <Expand open={compareOpen}>
                <div
                  id="plan-comparison"
                  className="border-border/60 border-t px-4 pt-3.5 pb-3.5"
                >
                  {/* Phones compare one plan at a time; four narrow columns
                      made the values wrap into unreadable stacks. */}
                  <div className="@min-[56rem]/upgrade:hidden">
                    <div
                      role="group"
                      aria-label="Choose a plan to compare"
                      className="bg-muted/60 grid gap-1 rounded-lg p-1"
                      style={{
                        gridTemplateColumns: `repeat(${plans.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {plans.map((p) => {
                        const selected = p.id === comparePlanId
                        return (
                          <button
                            key={p.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setComparePlan(p.id)}
                            className={cn(
                              "ease-standard focus-visible:ring-ring h-9 rounded-md text-[13px] font-medium transition-colors duration-(--duration-select) outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11",
                              selected
                                ? "bg-background text-foreground dark:bg-selected shadow-xs dark:shadow-none"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {p.name}
                          </button>
                        )
                      })}
                    </div>
                    {comparePlanInfo && (
                      <div className="mt-3 flex items-baseline justify-between gap-3">
                        <p className="text-sm font-medium">
                          {comparePlanInfo.name}
                        </p>
                        <p className="text-muted-foreground text-right text-xs tabular-nums">
                          {comparePlanInfo.id === "free"
                            ? "Free"
                            : comparePlanInfo.price
                              ? `${planPrice(comparePlanInfo)} / ${data?.period ?? "month"}`
                              : "Price unavailable"}
                        </p>
                      </div>
                    )}
                    {comparison.map((group) => (
                      <div key={group.title} className="mt-4">
                        <h3 className="text-muted-foreground text-xs font-medium">
                          {group.title}
                        </h3>
                        <div className="border-border/50 mt-1.5 border-t">
                          {group.rows.map((row) => (
                            <div
                              key={row.label}
                              className="border-border/40 flex items-center justify-between gap-4 border-b py-2.5 text-[13px]"
                            >
                              <span className="text-muted-foreground">
                                {row.label}
                              </span>
                              <span className="flex max-w-[58%] min-w-0 justify-end text-right">
                                <CellValue
                                  value={row.values[comparePlanIndex] ?? false}
                                />
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden @min-[56rem]/upgrade:block">
                    <div
                      className="text-muted-foreground -mx-2 grid gap-2 px-2 pb-2.5 text-[11px] font-medium"
                      style={compareColumns}
                    >
                      <span aria-hidden />
                      {plans.map((p) => (
                        <span key={p.id} className="text-center">
                          <span className="text-foreground block text-[13px] font-medium">
                            {p.name}
                          </span>
                          <span className="block text-xs tabular-nums">
                            {planPrice(p) ?? "Unavailable"}
                          </span>
                        </span>
                      ))}
                    </div>
                    {comparison.map((group) => (
                      <div
                        key={group.title}
                        className="border-border/60 border-t"
                      >
                        <h3 className="text-muted-foreground pt-3 pb-1 text-xs font-medium">
                          {group.title}
                        </h3>
                        {group.rows.map((row) => (
                          <div
                            key={row.label}
                            className="border-border/40 hover:bg-foreground/[0.025] -mx-2 grid gap-2 rounded-lg border-t px-2 py-2.5 text-[13px] transition-colors"
                            style={compareColumns}
                          >
                            <span className="text-muted-foreground">
                              {row.label}
                            </span>
                            {row.values.map((value, i) => (
                              <span
                                key={i}
                                className="text-center tabular-nums"
                              >
                                <CellValue value={value} className="mx-auto" />
                              </span>
                            ))}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </Expand>
            </div>
          </section>
        )}

        <section className="mt-8 md:mt-10">
          <h2 className="text-base font-semibold tracking-tight">
            Common questions
          </h2>
          <div
            className={cn(
              SETTINGS_CARD,
              "mt-3 overflow-hidden rounded-2xl border-black/[0.08] shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] dark:border-white/[0.1] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]"
            )}
          >
            {FAQ.map((item, i) => (
              <div
                key={item.q}
                className="border-border/60 border-t first:border-t-0"
              >
                <button
                  type="button"
                  aria-expanded={faqOpen === i}
                  aria-controls={`faq-panel-${i}`}
                  onClick={() => setFaqOpen(faqOpen === i ? null : i)}
                  className="hover:bg-accent focus-visible:ring-ring flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-[13px] font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-inset pointer-coarse:min-h-11"
                >
                  {item.q}
                  <ChevronDown
                    className={cn(
                      "text-muted-icon ease-standard size-4 shrink-0 transition-transform duration-(--duration-dropdown)",
                      faqOpen === i && "rotate-180"
                    )}
                    strokeWidth={1.8}
                  />
                </button>
                <Expand open={faqOpen === i}>
                  <p
                    id={`faq-panel-${i}`}
                    className="text-muted-foreground px-4 pb-3 text-[13px] leading-5 text-pretty"
                  >
                    {item.a}
                  </p>
                </Expand>
              </div>
            ))}
          </div>
        </section>
      </section>

      <OrlonAuthDialog
        open={authMode !== null}
        onOpenChange={(open) => !open && setAuthMode(null)}
        initialMode={authMode ?? "login"}
      />
      <BillingEmailDialog open={billingOpen} onOpenChange={setBillingOpen} />
    </div>
  )
}
