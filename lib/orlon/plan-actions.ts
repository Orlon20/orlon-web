import type { OrlonPlanInfo } from "./account-provider"
import type { KoFiBilling } from "./billing"

export const PLAN_RANK: Record<string, number> = {
  free: 0,
  plus: 1,
  pro: 2,
}

export type PlanActionKind =
  | "loading"
  | "current"
  | "included"
  | "signup"
  | "signin"
  | "checkout"
  | "manage"
  | "unavailable"

export type PlanAction = {
  kind: PlanActionKind
  label: string
  primary: boolean
  href?: string
  pending?: boolean
  disabled?: boolean
}

export type PlanState = {
  signedIn: boolean
  initializing: boolean
  currentPlan: string | null
  planStatus: "active" | "expired" | "free" | null
  lapsedPlan: string | null
  manageUrl: string | null
  primaryPlanId: string | null
  pendingPlan: string | null
  /** Where the current plan came from; undefined when the caller doesn't know. */
  planSource?: "kofi" | "owner" | null
  billing?: KoFiBilling | null
}

// Unknown plan (null) has no rank: it is neither free nor an upgrade target.
// Callers gating purchases on a confirmed plan must check for null first.
const rank = (id: string | null | undefined) =>
  id == null ? -1 : (PLAN_RANK[id] ?? 0)

/** True when choosing this plan is an upgrade rather than a downgrade. */
export function planIsUpgrade(
  planId: string,
  currentPlan: string | null
): boolean {
  return rank(planId) > rank(currentPlan)
}

/**
 * The one action the page should make primary: renewing a lapsed membership
 * first, then the recommended Plus tier, then the next available upgrade.
 * Plans without a checkout link cannot be a primary purchase action.
 */
export function choosePrimaryPlanId(
  plans: OrlonPlanInfo[],
  state: {
    signedIn: boolean
    currentPlan: string | null
    planStatus: "active" | "expired" | "free" | null
    lapsedPlan: string | null
  }
): string | null {
  const current = state.currentPlan
  const higher = plans.filter(
    (plan) => plan.id !== "free" && planIsUpgrade(plan.id, current)
  )
  const buyable = (plan: OrlonPlanInfo) =>
    !state.signedIn || Boolean(plan.checkout)

  if (state.planStatus === "expired" && state.lapsedPlan) {
    const lapsed = higher.find(
      (plan) => plan.id === state.lapsedPlan && buyable(plan)
    )
    if (lapsed) return lapsed.id
  }

  if (state.signedIn) {
    const plus = higher.find((plan) => plan.id === "plus" && buyable(plan))
    if (plus) return plus.id
    return higher.find(buyable)?.id ?? null
  }

  const plus = higher.find((plan) => plan.id === "plus")
  if (plus) return plus.id
  if (higher.length) return higher[0].id
  return plans.some((plan) => plan.id === "free") ? "free" : null
}

/**
 * What a plan card's button should say and do. A current plan is never a
 * purchase, Free is always included and has nothing to manage, a lower paid
 * tier is managed where the membership lives, and only an upgrade with a real
 * Ko-fi link is a checkout.
 */
export function planAction(plan: OrlonPlanInfo, state: PlanState): PlanAction {
  const primary = state.primaryPlanId === plan.id

  if (state.initializing) {
    return { kind: "loading", label: "", primary: false, disabled: true }
  }

  if (!state.signedIn) {
    if (plan.id === "free") {
      return { kind: "signup", label: "Create account", primary }
    }
    return {
      kind: "signin",
      label: `Sign in to get ${plan.name}`,
      primary,
    }
  }

  const current = state.currentPlan
  // Signed in but the server hasn't confirmed a plan yet: never guess
  // "free" (that is the mislabel bug). Show loading, not a purchase CTA.
  if (current === null) {
    return { kind: "loading", label: "", primary: false, disabled: true }
  }
  if (plan.id === current) {
    return { kind: "current", label: "Current plan", primary: false }
  }

  // Free is included with every account: it is never sold or managed on Ko-fi.
  if (plan.id === "free") {
    return { kind: "included", label: "Included", primary: false }
  }

  if (!planIsUpgrade(plan.id, current)) {
    // Ko-fi can only manage a membership that lives there: a Ko-fi plan or a
    // billing record. Owner grants are managed by Orlon itself.
    const koFiManaged =
      state.planSource === "kofi" ||
      Boolean(state.billing) ||
      // Callers that predate planSource/billing keep the old Ko-fi action.
      (state.planSource === undefined && state.billing === undefined)
    if (!koFiManaged) {
      return {
        kind: "manage",
        label: state.planSource === "owner" ? "Managed by Orlon" : "Manage plan",
        primary: false,
        disabled: true,
      }
    }
    return {
      kind: "manage",
      label: "Manage on Ko-fi",
      primary: false,
      href: state.manageUrl ?? undefined,
      disabled: !state.manageUrl,
    }
  }

  if (!plan.checkout) {
    return { kind: "unavailable", label: "Unavailable", primary: false }
  }

  const lapsedHere =
    state.planStatus === "expired" && state.lapsedPlan === plan.id
  const label = lapsedHere
    ? `Renew ${plan.name}`
    : current === "free"
      ? `Get ${plan.name}`
      : `Upgrade to ${plan.name}`

  return {
    kind: "checkout",
    label,
    primary,
    href: plan.checkout,
    pending: state.pendingPlan === plan.id,
  }
}
