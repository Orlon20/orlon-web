/**
 * Regression tests for two reported bugs:
 *
 * 1) Changing the pfp reset the display name to the username until refresh
 *    (stale profile refetch overwrote the optimistic patch).
 * 2) Paid users were shown as "free plan" (unconfirmed/missing plan was
 *    guessed as "free" in session parsing and plan actions).
 */
import assert from "node:assert/strict"
import { test } from "node:test"

const { publicUser } = await import("../lib/orlon/session.ts")
const { mergeProfile } = await import("../lib/orlon/profile-merge.ts")
const { planAction, planIsUpgrade } = await import("../lib/orlon/plan-actions.ts")

const base = { username: "anaysrivastava", name: "bash" }

// --- Bug 2: session parsing must never guess "free" ---

test("publicUser: legacy payload with no plan fields stays unconfirmed (null)", () => {
  const user = publicUser({ ...base })
  assert.equal(user.plan, null)
  assert.equal(user.planStatus, null)
})

test("publicUser: planKnown:false is never guessed free", () => {
  const user = publicUser({ ...base, planKnown: false, plan: "pro" })
  assert.equal(user.plan, null)
})

test("publicUser: confirmed plans pass through, including genuine free", () => {
  assert.equal(publicUser({ ...base, plan: "pro", planStatus: "active" }).plan, "pro")
  assert.equal(publicUser({ ...base, plan: "free", planStatus: "free" }).plan, "free")
  assert.equal(
    publicUser({ ...base, plan: "free", planStatus: "free" }).planStatus,
    "free"
  )
})

test("publicUser: unknown plan value is unconfirmed, not free", () => {
  assert.equal(publicUser({ ...base, plan: "enterprise" }).plan, null)
})

test("publicUser: legacy Go plans map to Plus", () => {
  assert.equal(publicUser({ ...base, plan: "go", planStatus: "active" }).plan, "plus")
  assert.equal(
    publicUser({ ...base, plan: "free", planStatus: "expired", planLapsed: "go" }).planLapsed,
    "plus"
  )
})

// --- Bug 2 (client): plan actions must not treat unknown as free ---

const PLANS = [
  { id: "free", name: "Free", price: null, tagline: "", perks: [], checkout: null },
  { id: "plus", name: "Plus", price: "6.99", tagline: "", perks: [], checkout: "https://example.test/plus" },
]

const unknownState = {
  signedIn: true,
  initializing: false,
  currentPlan: null,
  planStatus: null,
  lapsedPlan: null,
  manageUrl: null,
  primaryPlanId: "plus",
  pendingPlan: null,
}

test("planAction: unconfirmed plan shows loading, never a purchase CTA", () => {
  const action = planAction(PLANS[1], unknownState)
  assert.equal(action.kind, "loading")
  assert.equal(action.disabled, true)
  assert.equal(planAction(PLANS[0], unknownState).kind, "loading")
})

test("planIsUpgrade: unknown current is not rank-equal to free", () => {
  assert.equal(planIsUpgrade("free", null), true) // -1 rank: unknown < free
  assert.equal(planIsUpgrade("plus", "free"), true)
  assert.equal(planIsUpgrade("plus", "pro"), false)
})

test("planAction: confirmed free member still gets purchase actions", () => {
  const action = planAction(PLANS[1], { ...unknownState, currentPlan: "free", planStatus: "free" })
  assert.equal(action.kind, "checkout")
  assert.equal(action.label, "Get Plus")
})

// --- Bug 1: profile merge must not let stale nulls erase known fields ---

test("mergeProfile: stale null name never erases the known display name", () => {
  const current = { name: "bash", color: null, image: "data:image/jpeg;base64,x" }
  const stale = { name: null, color: null, image: null }
  const merged = mergeProfile(current, stale)
  assert.equal(merged.name, "bash")
  assert.equal(merged.image, "data:image/jpeg;base64,x")
})

test("mergeProfile: fresh values win when the server returns them", () => {
  const current = { name: "bash", color: null, image: "old" }
  const fresh = { name: "bash", color: "#112233", image: "new" }
  const merged = mergeProfile(current, fresh)
  assert.equal(merged.image, "new")
  assert.equal(merged.color, "#112233")
})

test("mergeProfile: no current profile returns the fetched one", () => {
  const fetched = { name: "bash", color: null, image: null }
  assert.deepEqual(mergeProfile(null, fetched), fetched)
  assert.deepEqual(mergeProfile(undefined, fetched), fetched)
})

test("mergeProfile: unavailable refetch keeps the current profile", () => {
  const current = { name: "bash", color: null, image: "x" }
  assert.deepEqual(mergeProfile(current, null), current)
})
