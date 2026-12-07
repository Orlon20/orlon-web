"use client"

import {
  OrlonAuthDialog,
  type AuthMode,
} from "@/app/components/layout/account/orlon-auth-dialog"
import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { Button } from "@/components/ui/button"
import {
  PLAN_LABELS,
  useOrlonAccount,
  useOrlonPlans,
} from "@/lib/orlon/account-provider"
import {
  KOFI_ACCOUNT_URL,
  koFiBillingOf,
  timestampMs,
} from "@/lib/orlon/billing"
import { cn } from "@/lib/utils"
import { ArrowUpRight, Check } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { useSettingsAuth } from "../settings-auth-context"
import {
  formatDate,
  Group,
  Row,
  SETTINGS_ACTION,
  SettingsSkeleton,
  SettingsUnavailable,
} from "./shared"

export function SubscriptionSettings({ onNavigate }: { onNavigate: () => void }) {
  const { account, isInitializing, refresh } = useOrlonAccount()
  const showSkeleton = useDelayedLoading(isInitializing)
  const { data: catalog } = useOrlonPlans(account.state === "signedIn")
  const requestAuth = useSettingsAuth()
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
        title="Plan status is unavailable"
        onRetry={() => void refresh()}
        body="Try again to check your membership."
      />
    )
  }

  if (account.state !== "signedIn") {
    const pending = account.state === "pending"
    const mode = pending ? "verify" : "login"
    return (
      <Group>
        <div className="flex flex-col items-start gap-3 p-4">
          <p className="text-sm font-medium">
            {pending ? "Verify your email to manage your plan" : "Sign in to manage a plan"}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button className={SETTINGS_ACTION} onClick={() => {
              if (requestAuth) requestAuth(mode)
              else setAuthMode(mode)
            }}>
              {pending ? "Verify email" : "Sign in"}
            </Button>
            <Button variant="outline" className={SETTINGS_ACTION} asChild>
              <Link href="/upgrade" onNavigate={onNavigate}>View plans</Link>
            </Button>
          </div>
        </div>
        {authMode && (
          <OrlonAuthDialog
            open
            onOpenChange={(open) => { if (!open) setAuthMode(null) }}
            initialMode={authMode}
          />
        )}
      </Group>
    )
  }

  const { user } = account
  const { plan, planSource } = user
  const untilMs = user.planUntil ? timestampMs(user.planUntil) : null
  const expired =
    user.planStatus === "expired" ||
    (untilMs !== null && untilMs <= Date.now())
  const paid = plan !== null && plan !== "free" && !expired
  const billing = koFiBillingOf(user)
  const koFiManaged = planSource === "kofi" || Boolean(billing)
  const info = catalog?.plans.find((item) => item.id === plan)
  const perks = info?.perks.slice(0, 5) ?? []
  const until = formatDate(user.planUntil)
  const billingUntil = formatDate(billing?.until ?? null)
  const billingInfo = catalog?.plans.find((item) => item.id === billing?.plan)
  const manageUrl = catalog?.manageUrl ?? KOFI_ACCOUNT_URL

  return (
    <div className="flex flex-col gap-6 pb-8">
      <Group label="Current plan">
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <p className="text-lg leading-7 font-medium tracking-tight">
                {plan ? `Orlon ${PLAN_LABELS[plan]}` : "Plan unavailable"}
              </p>
              {paid && (
                <span className="bg-(--chip) text-foreground/80 rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                  Active
                </span>
              )}
            </div>
            {info?.tagline && <p className="text-muted-foreground mt-1 text-[13px] leading-5">{info.tagline}</p>}
          </div>
          <Button variant={plan === "pro" ? "outline" : "default"} className={SETTINGS_ACTION} asChild>
            <Link href="/upgrade" onNavigate={onNavigate}>
              {plan === "pro" || !plan ? "View plans" : paid ? "Change plan" : "Upgrade"}
            </Link>
          </Button>
        </div>
        {expired && planSource === "owner" && (
          <p className="text-warning px-4 py-3 text-sm sm:px-5">
            Your manual access has ended.
          </p>
        )}
      </Group>

      {perks.length > 0 && (
        <Group label="Included in your plan" index={1}>
          <ul className="divide-(--edge) divide-y">
            {perks.map((perk, index) => (
              <li
                key={`${index}-${perk}`}
                className="flex items-start gap-3 px-4 py-3 text-[13.5px] leading-5"
              >
                <Check
                  aria-hidden
                  className="text-muted-icon mt-0.5 size-4 shrink-0"
                  strokeWidth={1.8}
                />
                <span className="text-foreground/90 wrap-anywhere">{perk}</span>
              </li>
            ))}
          </ul>
        </Group>
      )}

      {(billing || planSource) && (
        <Group label="Billing" index={2}>
          {billing && (
            <Row label="Ko-fi membership">
              Orlon {PLAN_LABELS[billing.plan]}{billing.status === "expired" ? " · Ended" : ""}
            </Row>
          )}
          {billingUntil && (
            <Row label={billing?.status === "expired" ? "Access ended" : "Access through"}>{billingUntil}</Row>
          )}
          {billing?.status === "active" && billingInfo?.price && (
            <Row label="Listed price">
              <span className="tabular-nums">${billingInfo.price} / {catalog?.period ?? "month"}</span>
            </Row>
          )}
          {planSource === "owner" && (
            <Row label="Orlon grant">{expired ? "Ended" : until ? `Access through ${until}` : "No end date"}</Row>
          )}
          {koFiManaged && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-4">
              <p className="text-muted-foreground text-xs leading-5">Update payment details, view receipts, or cancel</p>
              <Button variant="outline" size="sm" className={cn(SETTINGS_ACTION, "whitespace-normal")} asChild>
                <a href={manageUrl} target="_blank" rel="noopener noreferrer">
                  Manage on Ko-fi
                  <ArrowUpRight aria-hidden className="size-4" strokeWidth={1.8} />
                </a>
              </Button>
            </div>
          )}
        </Group>
      )}
    </div>
  )
}
