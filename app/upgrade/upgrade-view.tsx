"use client"

import {
  OrlonAuthDialog,
  type AuthMode,
} from "@/app/components/layout/account/orlon-auth-dialog"
import { OrlonIcon } from "@/components/icons/orlon"
import { Button } from "@/components/ui/button"
import {
  PLAN_LABELS,
  useOrlonAccount,
  useOrlonPlans,
  type OrlonPlans,
} from "@/lib/orlon/account-provider"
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
  Feather,
  Gem,
  Layers,
  Loader2,
  Sparkles,
  X,
  Zap,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { BillingEmailDialog } from "./billing-email-dialog"

const ICONS = { free: Feather, go: Zap, plus: Sparkles, pro: Gem } as const
const ICON = { className: "size-4 shrink-0", strokeWidth: 1.8 } as const
const INHERITED = /^everything in /i

type Checkout =
  | { state: "idle" }
  | { state: "waiting"; plan: string; since: number }
  | { state: "active"; plan: string }
  | { state: "delayed"; plan: string; since: number }

// Ko-fi confirms through Orlon's server; we only ever *read* the result.
const POLL_MS = 6000
const PATIENCE_MS = 3 * 60_000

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

const BUTTON_BASE =
  "h-9 w-full rounded-full px-3.5 text-[13px] shadow-none transition-[color,background-color,border-color,box-shadow,opacity,transform] active:scale-[0.99] motion-reduce:active:scale-100"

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
        className="bg-muted h-9 w-full animate-pulse rounded-full"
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
          aria-label="Manage membership on Ko-fi, opens in a new tab"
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
        className={BUTTON_BASE}
        onClick={() => onAuth(action.kind === "signup" ? "signup" : "login")}
      >
        {action.label}
      </Button>
    )
  }

  return (
    <Button
      variant={action.primary ? "default" : "outline"}
      className={BUTTON_BASE}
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
    a: "Usually under a minute. This page checks automatically after you return from Ko-fi, so there's no need to refresh.",
  },
  {
    q: "Which email should I use on Ko-fi?",
    a: "The email on your Orlon account. That's how a payment is matched to you. If you pay with a different email, link it first.",
  },
  {
    q: "How do I change or cancel my plan?",
    a: "Memberships are managed on your Ko-fi account. When a membership ends, your account returns to Free.",
  },
]

export function UpgradeView({
  initialPlans = null,
}: {
  initialPlans?: OrlonPlans | null
}) {
  const router = useRouter()
  const { account, isInitializing, refresh } = useOrlonAccount()
  const { data, isLoading, isError, isFetching, refetch } = useOrlonPlans(
    true,
    initialPlans
  )
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const [billingOpen, setBillingOpen] = useState(false)
  const [compareOpen, setCompareOpen] = useState(false)
  const [comparePlan, setComparePlan] = useState<string | null>(null)
  const [faqOpen, setFaqOpen] = useState<number | null>(null)
  const [checkout, setCheckout] = useState<Checkout>({ state: "idle" })
  const [copied, setCopied] = useState(false)
  const [shaded, setShaded] = useState(false)
  const lastOpen = useRef(0)
  const checking = useRef(false)
  const checkoutRef = useRef(checkout)
  const setCheckoutState = useCallback((next: Checkout) => {
    checkoutRef.current = next
    setCheckout(next)
  }, [])

  const signedIn = account.state === "signedIn"
  const user = signedIn ? account.user : null
  const paidMembership = Boolean(
    user?.plan && user.plan !== "free" && user.planStatus !== "expired"
  )
  // An expired membership means the account is effectively on Free.
  const currentPlan = user
    ? user.planStatus === "expired"
      ? "free"
      : (user.plan ?? null)
    : null

  const effectiveCurrentPlan =
    currentPlan ?? (signedIn ? ("free" as const) : null)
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
  // A pending message is only honest while the clicked plan is still an
  // upgrade that exists in the catalog. A downgrade or an already-active
  // plan must never look like a payment is waiting.
  const pendingTarget =
    checkout.state === "waiting" || checkout.state === "delayed"
      ? checkout.plan
      : null
  const pendingPlan =
    pendingTarget &&
    signedIn &&
    plans.some((plan) => plan.id === pendingTarget) &&
    planIsUpgrade(pendingTarget, currentPlan)
      ? pendingTarget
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

  // The header is transparent at the top and gains an edge once the page
  // moves, so the floating Close never sits on bare content.
  useEffect(() => {
    const onScroll = () => setShaded(window.scrollY > 2)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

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
        still.since !== current.since
      ) {
        return
      }
      if (
        next.state === "signedIn" &&
        next.user.planStatus !== "expired" &&
        next.user.plan &&
        PLAN_RANK[next.user.plan] >= PLAN_RANK[current.plan]
      ) {
        setCheckoutState({ state: "active", plan: next.user.plan })
      }
    } catch {
      // A network hiccup is not an activation. Keep waiting (or delayed).
    } finally {
      checking.current = false
    }
  }, [refresh, setCheckoutState])

  useEffect(() => {
    if (checkout.state !== "waiting" || !pendingPlan) return
    const onFocus = () => {
      if (!document.hidden) void check()
    }
    const timer = window.setInterval(() => {
      if (Date.now() - checkout.since > PATIENCE_MS) {
        setCheckoutState({
          state: "delayed",
          plan: checkout.plan,
          since: checkout.since,
        })
      } else {
        void check()
      }
    }, POLL_MS)
    window.addEventListener("focus", onFocus)
    document.addEventListener("visibilitychange", onFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", onFocus)
      document.removeEventListener("visibilitychange", onFocus)
    }
  }, [checkout, pendingPlan, check, setCheckoutState])

  /* eslint-disable react-hooks/purity -- checked in the click handler, never during render */
  const startCheckout = (plan: string) => {
    // Only an upgrade can be bought here. Lower tiers are managed on Ko-fi.
    if (!signedIn || !planIsUpgrade(plan, currentPlan)) return false
    // Reopening the same waiting checkout should not restart its patience.
    const current = checkoutRef.current
    if (current.state === "waiting" && current.plan === plan) return true
    // Guard against double clicks opening several Ko-fi tabs.
    if (Date.now() - lastOpen.current < 2000) return false
    lastOpen.current = Date.now()
    setCheckoutState({ state: "waiting", plan, since: Date.now() })
    return true
  }
  /* eslint-enable react-hooks/purity */

  const close = () => {
    if (window.history.length > 1) router.back()
    else router.push("/")
  }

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

  const actionState = {
    signedIn,
    initializing: isInitializing,
    currentPlan,
    planStatus: user?.planStatus ?? null,
    lapsedPlan: user?.planLapsed ?? null,
    manageUrl: data?.manageUrl ?? null,
    primaryPlanId,
    pendingPlan,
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
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring ml-auto shrink-0 rounded-full text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
          onClick={() => setCheckoutState({ state: "idle" })}
        >
          Dismiss
        </button>
      </>
    ) : checkout.state === "active" && signedIn ? (
      <>
        <CircleCheck className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} />
        <span>
          {PLAN_LABELS[checkout.plan as keyof typeof PLAN_LABELS] ??
            "Your plan"}{" "}
          is active. Your new models and limits are ready.
        </span>
        <Link
          href="/"
          className="text-foreground focus-visible:ring-ring ml-auto shrink-0 rounded-full text-xs underline-offset-4 outline-none hover:underline focus-visible:ring-[3px]"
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
          className="text-foreground focus-visible:ring-ring ml-auto shrink-0 rounded-full text-xs underline-offset-4 outline-none hover:underline focus-visible:ring-[3px]"
          onClick={() => {
            setCheckoutState({
              state: "waiting",
              plan: checkout.plan,
              since: Date.now(),
            })
          }}
        >
          Check again
        </button>
      </>
    ) : null

  return (
    <div className="bg-background text-foreground min-h-dvh w-full flex-1">
      <header
        className={cn(
          "ease-standard sticky top-0 z-10 border-b backdrop-blur-md transition-[background-color,border-color] duration-(--duration-page)",
          shaded
            ? "bg-background/90 border-border/60"
            : "bg-background/80 border-transparent"
        )}
      >
        <div className="mx-auto flex min-h-12 w-full max-w-[1200px] items-center justify-between px-4 pt-[env(safe-area-inset-top)] md:px-6">
          <Link
            href="/"
            aria-label="Orlon home"
            // Mark only, matching the sidebar header.
            className="hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:ring-ring ease-standard -ml-1 grid size-10 place-items-center rounded-lg transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
          >
            <OrlonIcon className="h-auto w-[22px]" />
          </Link>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="text-muted-foreground hover:text-foreground hover:bg-accent/50 active:bg-accent/80 focus-visible:bg-accent/50 focus-visible:ring-ring -mr-1 inline-flex size-10 items-center justify-center rounded-lg transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
          >
            <X className="size-5" strokeWidth={1.8} />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] px-4 pt-5 pb-[calc(3rem+env(safe-area-inset-bottom))] md:px-6 md:pt-7">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-[24px] leading-7 font-semibold tracking-tight text-balance md:text-[30px] md:leading-[1.15]">
            More possibilities with Orlon.
          </h1>
          <p className="text-muted-foreground mt-1.5 text-[13px] text-balance md:text-sm">
            Choose the experience that works for you.
          </p>
          {plans.length > 0 && (
            <p className="text-muted-foreground mt-1 text-[11px]">
              Paid plans are monthly memberships on Ko-fi.
            </p>
          )}
        </div>

        <div className="mx-auto mt-5 max-w-3xl" aria-live="polite">
          {banner && (
            <div
              role="status"
              className="bg-card border-border/70 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px]"
            >
              {banner}
            </div>
          )}
          {user?.planStatus === "expired" && user.planLapsed && !banner && (
            <div className="bg-card border-border/70 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px]">
              <CircleAlert
                className="text-warning mt-0.5 size-4 shrink-0"
                strokeWidth={1.8}
              />
              <p>
                Your {PLAN_LABELS[user.planLapsed]} membership has ended.{" "}
                {data?.manageUrl ? (
                  <a
                    href={data.manageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-foreground focus-visible:ring-ring rounded-lg underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-[3px]"
                  >
                    Renew it on Ko-fi
                  </a>
                ) : (
                  "Renew it on Ko-fi"
                )}{" "}
                to get it back.
              </p>
            </div>
          )}
        </div>

        {isLoading ? (
          // Card-shaped placeholders: a slow catalog never reads as a gap.
          <div
            className="mt-5 grid gap-3 sm:grid-cols-2 md:mt-6 lg:grid-cols-4 lg:gap-3 xl:gap-4"
            aria-busy="true"
            aria-label="Loading plans"
          >
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="border-border/60 animate-pulse rounded-2xl border p-4 xl:p-5"
              >
                <div className="flex items-center gap-2.5">
                  <div className="bg-muted size-7 rounded-lg" />
                  <div className="bg-muted h-3.5 w-14 rounded" />
                </div>
                <div className="bg-muted mt-3 h-3 w-4/5 rounded" />
                <div className="bg-muted mt-4 h-7 w-24 rounded-md" />
                <div className="bg-muted mt-3 h-9 w-full rounded-full" />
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
          <div className="border-border/70 bg-card mx-auto mt-8 flex max-w-md flex-col items-center rounded-2xl border px-6 py-7 text-center">
            <span className="bg-muted text-muted-foreground grid size-9 place-items-center rounded-full">
              <CircleAlert className="size-4" strokeWidth={1.8} />
            </span>
            <p className="mt-2.5 text-[13px] font-medium">
              {isError
                ? "Plans couldn\u2019t be loaded."
                : "No plans are available right now."}
            </p>
            <p className="text-muted-foreground mt-1 text-[13px]">
              {isError
                ? "Check your connection and try again."
                : "Try again in a moment."}
            </p>
            <Button
              variant="outline"
              className="mt-3 h-9 rounded-full px-4 shadow-none"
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
          <div className="mt-5 grid gap-3 sm:grid-cols-2 md:mt-6 lg:grid-cols-4 lg:gap-3 xl:gap-4">
            {plans.map((plan) => {
              const Icon = ICONS[plan.id]
              // The badge marks the plan the page is actually recommending in
              // this state. For a Pro member, or an unavailable Plus checkout,
              // it would be a downgrade or a dead end.
              const recommended = plan.id === "plus" && primaryPlanId === "plus"
              const isCurrent = plan.id === effectiveCurrentPlan
              const action = planAction(plan, actionState)
              // "Everything in Go" is a stated inheritance, not a feature of
              // its own: it reads as a line above the plan's own perks.
              const inherited = plan.perks.find((perk) => INHERITED.test(perk))
              const perks = plan.perks.filter((perk) => !INHERITED.test(perk))
              return (
                <section
                  key={plan.id}
                  aria-labelledby={`plan-${plan.id}`}
                  className={cn(
                    "ease-standard relative flex flex-col rounded-2xl border p-4 transition-[border-color,box-shadow,background-color] duration-(--duration-hover) motion-reduce:transition-none xl:p-5",
                    recommended
                      ? "bg-card border-foreground/20 hover:border-foreground/30 shadow-sm dark:shadow-none"
                      : "border-border/70 bg-background/60 hover:border-foreground/20 hover:bg-card hover:shadow-sm"
                  )}
                >
                  <div className="relative flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="bg-accent text-foreground/70 grid size-7 shrink-0 place-items-center rounded-lg">
                        <Icon {...ICON} strokeWidth={1.9} />
                      </span>
                      <h2
                        id={`plan-${plan.id}`}
                        className="text-[15px] leading-5 font-semibold tracking-tight"
                      >
                        {plan.name}
                      </h2>
                    </div>
                    {(isCurrent || recommended) && (
                      <span
                        className={cn(
                          "mt-0.5 inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[10px] font-medium",
                          isCurrent
                            ? "bg-muted text-foreground/75"
                            : "bg-foreground text-background"
                        )}
                      >
                        {isCurrent ? "Your plan" : "Recommended"}
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground relative mt-2 min-h-9 text-[13px] leading-[18px] text-pretty">
                    {plan.tagline}
                  </p>
                  <p className="relative mt-3 flex h-8 items-baseline gap-1">
                    <span className="text-[30px] leading-none font-semibold tracking-tight tabular-nums">
                      ${plan.price ?? "0"}
                    </span>
                    <span className="text-muted-foreground text-[13px]">
                      {plan.price ? `/${data?.period ?? "month"}` : "forever"}
                    </span>
                  </p>
                  <div className="relative mt-4">
                    <PlanActionButton
                      action={action}
                      onAuth={setAuthMode}
                      onCheckout={() => startCheckout(plan.id)}
                    />
                  </div>
                  <div className="border-border/60 relative mt-4 flex flex-1 flex-col border-t pt-4">
                    {inherited && (
                      <p className="text-muted-foreground mb-2.5 flex items-center gap-1.5 text-[11px] leading-4">
                        <Layers
                          className="size-3.5 shrink-0"
                          strokeWidth={1.8}
                        />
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
                          <span className="text-pretty">{perk}</span>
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
          <div className="bg-card border-border/70 mx-auto mt-5 grid max-w-3xl gap-2 rounded-xl border px-3.5 py-3 text-[13px]">
            {user?.email ? (
              <p className="text-muted-foreground">
                {paidMembership ? (
                  <>
                    Your Ko-fi membership uses{" "}
                    <span className="text-foreground">{user.email}</span>.
                    Payments and renewals reach this account automatically.
                  </>
                ) : user?.planStatus === "expired" ? (
                  <>
                    Renew on Ko-fi with{" "}
                    <span className="text-foreground">{user.email}</span> and
                    your plan turns on automatically.
                  </>
                ) : (
                  <>
                    You&apos;ll pay on Ko-fi. Use{" "}
                    <span className="text-foreground">{user.email}</span> there
                    and your plan turns on automatically, usually within a
                    minute.
                  </>
                )}
              </p>
            ) : (
              <p className="text-muted-foreground">
                {paidMembership
                  ? "Use the same email as your Orlon account on Ko-fi so payments and renewals reach this account."
                  : user?.planStatus === "expired"
                    ? "Use the same email as your Orlon account when you renew on Ko-fi."
                    : "Use the same email as your Orlon account when you pay on Ko-fi."}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {user?.email && (
                <button
                  type="button"
                  onClick={copyEmail}
                  className="bg-accent/60 hover:bg-accent text-foreground focus-visible:ring-ring inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
                >
                  {copied ? (
                    <Check className="size-3.5" strokeWidth={2} />
                  ) : (
                    <Copy className="size-3.5" strokeWidth={1.8} />
                  )}
                  {copied ? "Copied" : "Copy email"}
                </button>
              )}
              {user?.membershipEmailVerificationAvailable && (
                <button
                  type="button"
                  onClick={() => setBillingOpen(true)}
                  className="bg-accent/60 hover:bg-accent text-foreground focus-visible:ring-ring inline-flex h-7 items-center rounded-full px-2.5 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
                >
                  {user.membershipEmailVerified
                    ? "Change linked email"
                    : "Link another email first"}
                </button>
              )}
              {data.manageUrl && user?.plan && user.plan !== "free" && (
                <a
                  href={data.manageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex h-7 items-center gap-1 rounded-full px-2 text-xs transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
                >
                  Manage membership
                  <ArrowUpRight className="size-3.5" strokeWidth={1.8} />
                </a>
              )}
            </div>
            {user?.membershipEmailVerified && (
              <p className="text-muted-foreground text-xs">
                A separate Ko-fi email is linked to your account, so payments
                from it reach you too.
              </p>
            )}
          </div>
        )}

        {comparison.length > 0 && (
          <section className="mx-auto mt-9 max-w-4xl md:mt-10">
            <h2 className="text-center text-base font-semibold tracking-tight">
              Compare plans
            </h2>
            <p className="text-muted-foreground mt-1 text-center text-[13px]">
              Every feature, side by side.
            </p>
            <div className="border-border/70 mt-3 overflow-hidden rounded-xl border">
              <button
                type="button"
                aria-expanded={compareOpen}
                aria-controls="plan-comparison"
                onClick={() => setCompareOpen((v) => !v)}
                className="hover:bg-accent/40 active:bg-accent/60 focus-visible:ring-ring flex w-full items-center gap-2 px-4 py-3 text-left text-[13px] font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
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
                  <div className="md:hidden">
                    <div
                      role="group"
                      aria-label="Choose a plan to compare"
                      className="bg-muted/60 grid gap-1 rounded-full p-1"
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
                              "ease-standard focus-visible:ring-ring h-9 rounded-full text-[13px] font-medium transition-colors duration-(--duration-select) outline-none focus-visible:ring-[3px]",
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
                          {comparePlanInfo.price
                            ? `$${comparePlanInfo.price} / ${data?.period ?? "month"}`
                            : "Free forever"}
                        </p>
                      </div>
                    )}
                    {comparison.map((group) => (
                      <div key={group.title} className="mt-4">
                        <h3 className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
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

                  <div className="hidden md:block">
                    <div
                      className="text-muted-foreground grid gap-2 pb-2.5 text-[11px] font-medium"
                      style={compareColumns}
                    >
                      <span aria-hidden />
                      {plans.map((p) => (
                        <span key={p.id} className="text-center">
                          <span className="text-foreground block text-[13px] font-medium">
                            {p.name}
                          </span>
                          <span className="block text-xs tabular-nums">
                            {p.price ? `$${p.price}` : "$0"}
                          </span>
                        </span>
                      ))}
                    </div>
                    {comparison.map((group) => (
                      <div
                        key={group.title}
                        className="border-border/60 border-t"
                      >
                        <h3 className="text-muted-foreground pt-3 pb-0.5 text-[11px] font-medium tracking-wide uppercase">
                          {group.title}
                        </h3>
                        {group.rows.map((row) => (
                          <div
                            key={row.label}
                            className="border-border/40 grid gap-2 border-t py-2.5 text-[13px]"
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

        <section className="mx-auto mt-9 max-w-3xl md:mt-10">
          <h2 className="text-center text-base font-semibold tracking-tight">
            Common questions
          </h2>
          <p className="text-muted-foreground mt-1 text-center text-[13px]">
            Paying, activating and managing a plan.
          </p>
          <div className="border-border/70 mt-3 overflow-hidden rounded-xl border">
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
                  className="hover:bg-accent/40 focus-visible:ring-ring flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-[13px] font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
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
      </main>

      <OrlonAuthDialog
        open={authMode !== null}
        onOpenChange={(open) => !open && setAuthMode(null)}
        initialMode={authMode ?? "login"}
      />
      <BillingEmailDialog open={billingOpen} onOpenChange={setBillingOpen} />
    </div>
  )
}
