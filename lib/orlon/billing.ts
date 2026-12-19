export const KOFI_ACCOUNT_URL = "https://ko-fi.com/account/"

export type KoFiBilling = {
  plan: "plus" | "pro"
  status: "active" | "expired"
  until: number | null
}

export function parseKoFiBilling(value: unknown): KoFiBilling | null {
  if (!value || typeof value !== "object") return null
  const { plan, status, until } = value as Record<string, unknown>
  const normalized = plan === "go" ? "plus" : plan
  if (
    (normalized !== "plus" && normalized !== "pro") ||
    (status !== "active" && status !== "expired") ||
    (until !== null && (typeof until !== "number" || !Number.isFinite(until)))
  ) return null
  return { plan: normalized, status, until }
}

type PlanFields = {
  billing?: KoFiBilling | null
  plan?: string | null
  planSource?: string | null
  planStatus?: string | null
  planLapsed?: string | null
  planUntil?: number | null
}

/** The legacy account response carries Ko-fi billing in the effective plan fields. */
export function koFiBillingOf(user: PlanFields): KoFiBilling | null {
  if (user.billing !== undefined) return user.billing
  if (user.planSource !== "kofi") return null
  const expired = user.planStatus === "expired"
  const plan = expired ? user.planLapsed : user.plan
  return parseKoFiBilling({
    plan,
    status: expired ? "expired" : "active",
    until: user.planUntil ?? null,
  })
}

/** Orlon timestamps arrive as epoch seconds or milliseconds. */
export function timestampMs(value: number): number {
  return value < 1e12 ? value * 1000 : value
}

export function hasActiveKoFiMembership(
  user: PlanFields | null,
  now = Date.now()
): boolean {
  const billing = user ? koFiBillingOf(user) : null
  return (
    billing?.status === "active" &&
    (billing.until === null || timestampMs(billing.until) > now)
  )
}
