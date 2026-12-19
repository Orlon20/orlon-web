import assert from "node:assert/strict"
import { test } from "node:test"
import {
  choosePrimaryPlanId,
  planAction,
  planIsUpgrade,
} from "../lib/orlon/plan-actions.ts"

const checkout = (id) => `https://ko-fi.com/orlontechnologies/tiers?plan=${id}`
const PLANS = [
  {
    id: "free",
    name: "Free",
    price: null,
    tagline: "Try everything, no card needed",
    perks: [],
    checkout: null,
  },
  {
    id: "plus",
    name: "Plus",
    price: "6.99",
    tagline: "More models and higher limits",
    perks: [],
    checkout: checkout("plus"),
  },
  {
    id: "pro",
    name: "Pro",
    price: "9.99",
    tagline: "Every model and the highest limits",
    perks: [],
    checkout: checkout("pro"),
  },
]

const state = (overrides = {}) => ({
  signedIn: true,
  initializing: false,
  currentPlan: "free",
  planStatus: "active",
  lapsedPlan: null,
  manageUrl: "https://ko-fi.com/account/",
  primaryPlanId: "plus",
  pendingPlan: null,
  ...overrides,
})

test("signed-out visitors see a clear sign-in action on every paid plan", () => {
  const primary = choosePrimaryPlanId(PLANS, {
    signedIn: false,
    currentPlan: null,
    planStatus: null,
    lapsedPlan: null,
  })
  assert.equal(primary, "plus")
  assert.deepEqual(
    planAction(PLANS[0], state({ signedIn: false, primaryPlanId: primary })),
    {
      kind: "signup",
      label: "Create account",
      primary: false,
    }
  )
  assert.deepEqual(
    planAction(PLANS[1], state({ signedIn: false, primaryPlanId: primary })),
    {
      kind: "signin",
      label: "Sign in to get Plus",
      primary: true,
    }
  )
  assert.deepEqual(
    planAction(PLANS[2], state({ signedIn: false, primaryPlanId: primary })),
    {
      kind: "signin",
      label: "Sign in to get Pro",
      primary: false,
    }
  )
})

test("a free member gets one primary upgrade and the rest are secondary", () => {
  assert.equal(choosePrimaryPlanId(PLANS, state()), "plus")
  assert.equal(planAction(PLANS[0], state()).kind, "current")
  assert.equal(planAction(PLANS[1], state()).label, "Get Plus")
  assert.equal(planAction(PLANS[1], state()).primary, true)
  assert.equal(planAction(PLANS[2], state()).label, "Get Pro")
  assert.equal(planAction(PLANS[2], state()).primary, false)
})

test("lower paid tiers are included in the active plan, never managed on Ko-fi", () => {
  const plus = state({ currentPlan: "plus", primaryPlanId: "pro" })
  assert.equal(planAction(PLANS[1], plus).kind, "current")
  assert.equal(planAction(PLANS[2], plus).label, "Upgrade to Pro")

  const pro = state({
    currentPlan: "pro",
    primaryPlanId: null,
    planSource: "kofi",
    billing: null,
  })
  const lower = planAction(PLANS[1], pro)
  assert.equal(lower.kind, "included")
  assert.equal(lower.label, "Included in your plan")
  assert.equal(lower.href, undefined)
  assert.equal(lower.primary, false)
  assert.equal(planAction(PLANS[2], pro).kind, "current")
})

test("Free is included, never managed on Ko-fi, for paid members", () => {
  for (const currentPlan of ["plus", "pro"]) {
    const action = planAction(
      PLANS[0],
      state({ currentPlan, planSource: "kofi", billing: null })
    )
    assert.equal(action.kind, "included")
    assert.equal(action.label, "Included")
    assert.equal(action.href, undefined)
  }
})

test("a Plus member is offered Pro as the only primary upgrade", () => {
  const plus = state({ currentPlan: "plus", primaryPlanId: "pro" })
  assert.equal(planAction(PLANS[0], plus).kind, "included")
  assert.equal(planAction(PLANS[1], plus).kind, "current")
  const pro = planAction(PLANS[2], plus)
  assert.equal(pro.kind, "checkout")
  assert.equal(pro.label, "Upgrade to Pro")
  assert.equal(pro.primary, true)
})

test("a lapsed membership is renewed first, not cross-sold over it", () => {
  const plus = state({
    currentPlan: "free",
    planStatus: "expired",
    lapsedPlan: "plus",
    primaryPlanId: "plus",
  })
  const renew = planAction(PLANS[1], plus)
  assert.equal(renew.kind, "checkout")
  assert.equal(renew.label, "Renew Plus")
  assert.equal(renew.primary, true)
  assert.equal(planAction(PLANS[2], plus).primary, false)

  const pro = state({
    currentPlan: "free",
    planStatus: "expired",
    lapsedPlan: "pro",
    primaryPlanId: "pro",
  })
  assert.equal(planAction(PLANS[2], pro).label, "Renew Pro")
  assert.equal(planAction(PLANS[2], pro).primary, true)
})

test("unavailable checkout links disable honestly and lower tiers never manage on Ko-fi", () => {
  const noPlusCheckout = PLANS.map((plan) =>
    plan.id === "plus" ? { ...plan, checkout: null } : plan
  )
  const primary = choosePrimaryPlanId(noPlusCheckout, state())
  assert.equal(primary, "pro")
  assert.equal(
    planAction(noPlusCheckout[1], state({ primaryPlanId: primary })).kind,
    "unavailable"
  )

  const noManage = state({
    currentPlan: "pro",
    primaryPlanId: null,
    manageUrl: null,
  })
  const lower = planAction(PLANS[1], noManage)
  assert.equal(lower.kind, "included")
  assert.equal(lower.href, undefined)
})

test("pending checkout is marked on the button without changing the action", () => {
  const pending = state({ pendingPlan: "plus" })
  const action = planAction(PLANS[1], pending)
  assert.equal(action.kind, "checkout")
  assert.equal(action.pending, true)
  assert.equal(action.label, "Get Plus")
})

test("primary selection renews the lapsed tier before cross-selling", () => {
  assert.equal(
    choosePrimaryPlanId(PLANS, {
      signedIn: true,
      currentPlan: "free",
      planStatus: "expired",
      lapsedPlan: "plus",
    }),
    "plus"
  )
  assert.equal(
    choosePrimaryPlanId(PLANS, {
      signedIn: true,
      currentPlan: "free",
      planStatus: "expired",
      lapsedPlan: "pro",
    }),
    "pro"
  )
})

test("primary selection covers catalog edge cases", () => {
  assert.equal(
    choosePrimaryPlanId([PLANS[0]], {
      signedIn: false,
      currentPlan: null,
      planStatus: null,
      lapsedPlan: null,
    }),
    "free"
  )
  assert.equal(
    choosePrimaryPlanId(
      PLANS.filter((p) => p.id !== "plus"),
      {
        signedIn: false,
        currentPlan: null,
        planStatus: null,
        lapsedPlan: null,
      }
    ),
    "pro"
  )
  assert.equal(
    choosePrimaryPlanId(PLANS, {
      signedIn: true,
      currentPlan: "pro",
      planStatus: "active",
      lapsedPlan: null,
    }),
    null
  )
  assert.equal(
    choosePrimaryPlanId(PLANS, {
      signedIn: true,
      currentPlan: "plus",
      planStatus: "active",
      lapsedPlan: null,
    }),
    "pro"
  )
})

test("upgrade comparison is stable at every rank", () => {
  assert.equal(planIsUpgrade("plus", "free"), true)
  assert.equal(planIsUpgrade("pro", "plus"), true)
  assert.equal(planIsUpgrade("plus", "pro"), false)
  assert.equal(planIsUpgrade("pro", "free"), true)
  assert.equal(planIsUpgrade("free", "free"), false)
})
