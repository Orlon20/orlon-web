import type { OrlonPlans } from "./account-provider"
import { KOFI_ACCOUNT_URL } from "./billing"
import { orlonFetch } from "./route-utils"
import type { OrlonPlan } from "./session"

const IDS: OrlonPlan[] = ["free", "go", "plus", "pro"]
const KOFI = /^https:\/\/ko-fi\.com\/[A-Za-z0-9/_?=&.-]*$/
const CACHE_DURATION_MS = 5 * 60 * 1000

const text = (value: unknown, max: number) =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : ""

/** The Ko-fi page without a query, hash or trailing `/tiers`. */
const kofiPage = (url: string) =>
  url.replace(/[?#].*$/, "").replace(/\/tiers\/?$/, "").replace(/\/$/, "")

let cachedPlans: { data: OrlonPlans; fetchedAt: number } | null = null
let plansInFlight: Promise<OrlonPlans | null> | null = null

/**
 * Orlon's published plans, exactly as the server describes them. Prices and
 * perks are never hardcoded in the frontend. Checkout links are only passed
 * through when they point at Ko-fi, the provider Orlon actually uses.
 *
 * Normalised here so the plans page can render them on the server (no
 * placeholder on first paint) and the API route can return the same shape.
 */
export async function fetchPlans(request: Request): Promise<OrlonPlans | null> {
  if (cachedPlans && Date.now() - cachedPlans.fetchedAt < CACHE_DURATION_MS) {
    return cachedPlans.data
  }
  if (plansInFlight) return plansInFlight
  plansInFlight = loadPlans(request).finally(() => {
    plansInFlight = null
  })
  return plansInFlight
}

async function loadPlans(request: Request): Promise<OrlonPlans | null> {
  const { reply, data } = await orlonFetch(request, "/v1/plans")
  if (!reply?.ok) return null

  const kofi =
    typeof data.kofi === "string" && KOFI.test(data.kofi)
      ? data.kofi.replace(/\/$/, "")
      : null
  const plans = (Array.isArray(data.plans) ? data.plans : [])
    .filter(
      (p) =>
        p &&
        typeof p === "object" &&
        IDS.includes((p as Record<string, unknown>).id as OrlonPlan)
    )
    .map((p) => {
      const plan = p as Record<string, unknown>
      const price = text(plan.price, 10)
      const checkout =
        typeof plan.checkout === "string" && KOFI.test(plan.checkout)
          ? plan.checkout
          : null
      return {
        // Filtered to IDS above, so this is always a known plan id.
        id: String(plan.id) as OrlonPlan,
        name: text(plan.name, 20),
        price: /^\d+(\.\d{1,2})?$/.test(price) ? price : null,
        tagline: text(plan.tagline, 80) || null,
        perks: (Array.isArray(plan.perks) ? plan.perks : [])
          .slice(0, 10)
          .map((x) => text(x, 100))
          .filter(Boolean),
        // An explicit checkout (even null) is the server's answer; only a
        // missing field falls back to the Ko-fi tiers page.
        checkout: Object.hasOwn(plan, "checkout")
          ? checkout
          : kofi && plan.id !== "free"
            ? `${kofiPage(kofi)}/tiers`
            : null,
      }
    })

  if (plans.length === 0) return null

  const result: OrlonPlans = {
    plans,
    kofi,
    manageUrl: kofi ? KOFI_ACCOUNT_URL : null,
    period:
      data.period === "month" || data.period === "year" ? data.period : "month",
  }
  cachedPlans = { data: result, fetchedAt: Date.now() }
  return result
}
