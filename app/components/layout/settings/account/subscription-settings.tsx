"use client"

import {
  OrlonAuthDialog,
  type AuthMode,
} from "@/app/components/layout/account/orlon-auth-dialog"
import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { Button } from "@/components/ui/button"
import { EASE_STANDARD } from "@/lib/motion"
import {
  PLAN_LABELS,
  useOrlonAccount,
  useOrlonPlans,
} from "@/lib/orlon/account-provider"
import { cn } from "@/lib/utils"
import { ArrowUpRight, Check, CreditCard } from "lucide-react"
import { motion } from "motion/react"
import Link from "next/link"
import { useState } from "react"
import {
  formatDate,
  Group,
  Row,
  SettingsSkeleton,
  SettingsUnavailable,
} from "./shared"

/** Plan, status and the actions the real billing provider supports. */
export function SubscriptionSettings({ onNavigate }: { onNavigate: () => void }) {
  const { account, isInitializing, refresh } = useOrlonAccount()
  const showSkeleton = useDelayedLoading(isInitializing)
  const { data: catalog } = useOrlonPlans(true)
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)

  if (isInitializing) {
    return showSkeleton ? (
      <SettingsSkeleton />
    ) : (
      <div className="min-h-40" aria-busy="true" />
    )
  }
  if (account.state === "unsure") {
    return (
      <SettingsUnavailable
        onRetry={() => void refresh()}
        body="Orlon couldn't confirm your plan. Check your connection and try again."
      />
    )
  }

  if (account.state !== "signedIn") {
    return (
      <div className="flex flex-col gap-7 pb-8">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE_STANDARD }}
          className="bg-card border-border/50 flex flex-col items-center rounded-3xl border px-6 pt-8 pb-6 text-center"
        >
          <span className="bg-accent text-foreground/80 grid size-16 place-items-center rounded-full">
            <CreditCard className="size-7" strokeWidth={1.6} />
          </span>
          <p className="mt-4 text-xl font-semibold tracking-tight">
            Plans need an account
          </p>
          <p className="text-muted-foreground mt-1.5 max-w-sm text-sm leading-6 text-balance">
            Sign in to subscribe and keep your plan on every device.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button
              className="rounded-full px-5"
              onClick={() => setAuthMode("login")}
            >
              Sign in
            </Button>
            <Button variant="outline" className="rounded-full px-5" asChild>
              <Link href="/upgrade" onNavigate={onNavigate}>View plans</Link>
            </Button>
          </div>
        </motion.div>
        <OrlonAuthDialog
          open={authMode !== null}
          onOpenChange={(open) => !open && setAuthMode(null)}
          initialMode={authMode ?? "login"}
        />
      </div>
    )
  }

  const { user } = account
  const plan = user.plan
  const info = catalog?.plans.find((p) => p.id === plan)
  const expired = user.planStatus === "expired"
  const paid = plan !== null && plan !== "free" && !expired
  const until = formatDate(user.planUntil)
  const status = expired
    ? { text: "Ended", tone: "bg-warning/12 text-warning" }
    : paid
      ? { text: "Active", tone: "bg-success/12 text-success" }
      : plan === "free"
        ? { text: "Free", tone: "bg-muted text-foreground/75" }
        : { text: "Unknown", tone: "bg-muted text-foreground/75" }
  const perks = (info?.perks ?? []).slice(0, 5)

  return (
    <div className="flex flex-col gap-7 pb-8">
      {/* Current plan: name, status, price and what it includes. */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_STANDARD }}
        className="bg-card border-border/50 relative overflow-hidden rounded-3xl border p-6"
      >
        <div
          aria-hidden
          className="from-foreground/[0.06] pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b to-transparent"
        />
        <div className="relative flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-muted-foreground text-xs font-medium">
              Current plan
            </p>
            <div className="mt-1 flex items-center gap-2">
              <p className="text-2xl font-semibold tracking-tight">
                {plan ? PLAN_LABELS[plan] : "Unavailable"}
              </p>
              <span
                className={cn(
                  "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium",
                  status.tone
                )}
              >
                {status.text}
              </span>
            </div>
            {info?.tagline && (
              <p className="text-muted-foreground mt-1 text-sm">
                {info.tagline}
              </p>
            )}
          </div>
          {paid && info?.price && (
            <p className="shrink-0 text-right">
              <span className="text-2xl font-semibold tabular-nums">
                ${info.price}
              </span>
              <span className="text-muted-foreground block text-xs">
                per {catalog?.period ?? "month"}
              </span>
            </p>
          )}
        </div>
        {perks.length > 0 && (
          <ul className="relative mt-5 flex flex-col gap-2">
            {perks.map((perk, i) => (
              <motion.li
                key={perk}
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: 0.24,
                  ease: EASE_STANDARD,
                  delay: 0.12 + i * 0.04,
                }}
                className="flex items-start gap-2.5 text-sm"
              >
                <span className="bg-foreground/[0.07] mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full">
                  <Check className="size-3" strokeWidth={2.6} />
                </span>
                {perk}
              </motion.li>
            ))}
          </ul>
        )}
        <div className="relative mt-6 flex flex-wrap gap-2">
          {plan !== "pro" && (
            <Button className="rounded-full px-5" asChild>
              <Link href="/upgrade" onNavigate={onNavigate}>
                {paid ? "Change plan" : "Upgrade"}
              </Link>
            </Button>
          )}
          {plan === "pro" && (
            <Button variant="outline" className="rounded-full px-5" asChild>
              <Link href="/upgrade" onNavigate={onNavigate}>View plans</Link>
            </Button>
          )}
          {user.planSource === "kofi" && catalog?.manageUrl && (
            <Button
              variant="outline"
              className="group/kofi rounded-full px-5"
              asChild
            >
              <a
                href={catalog.manageUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Manage on Ko-fi
                <ArrowUpRight
                  className="size-4 transition-transform duration-(--duration-hover) group-hover/kofi:translate-x-0.5 group-hover/kofi:-translate-y-0.5"
                  strokeWidth={1.8}
                />
              </a>
            </Button>
          )}
        </div>
      </motion.div>

      {expired && user.planLapsed && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="bg-warning/10 text-warning rounded-2xl px-4 py-3 text-sm"
        >
          Your {PLAN_LABELS[user.planLapsed]} membership has ended. Renew it on
          Ko-fi to get it back.
        </motion.p>
      )}

      {(until || user.planSource) && (
        <Group
          label="Billing"
          index={1}
          footer={
            user.planSource === "kofi"
              ? "Cancelling, payment methods and receipts are handled on Ko-fi."
              : undefined
          }
        >
          {until && (
            <Row label={paid ? "Renews or ends" : "Ended on"}>{until}</Row>
          )}
          {user.planSource && (
            <Row label="Billed through">
              {user.planSource === "kofi"
                ? "Ko-fi membership"
                : "Granted by Orlon"}
            </Row>
          )}
        </Group>
      )}
    </div>
  )
}
