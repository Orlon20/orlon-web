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
    id: "go",
    name: "Go",
    price: "2.99",
    tagline: "More room for everyday use",
    perks: [],
    checkout: checkout("go"),
  },
  {
    id: "plus",
    name: "Plus",
    price: "6.99",
    tagline: "The right fit for most people",
    perks: [],
    checkout: checkout("plus"),
  },
  {
    id: "pro",
    name: "Pro",
    price: "14.99",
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
      label: "Sign in to get Go",
      primary: false,
    }
  )
  assert.deepEqual(
    planAction(PLANS[2], state({ signedIn: false, primaryPlanId: primary })),
    {
      kind: "signin",
      label: "Sign in to get Plus",
      primary: true,
    }
  )
})

test("a free member gets one primary upgrade and the rest are secondary", () => {
  assert.equal(choosePrimaryPlanId(PLANS, state()), "plus")
  assert.equal(planAction(PLANS[0], state()).kind, "current")
  assert.equal(planAction(PLANS[1], state()).label, "Get Go")
  assert.equal(planAction(PLANS[2], state()).primary, true)
  assert.equal(planAction(PLANS[3], state()).label, "Get Pro")
})

test("lower tiers are managed on Ko-fi, never checked out again", () => {
  const go = state({ currentPlan: "go", primaryPlanId: "plus" })
  assert.equal(planAction(PLANS[0], go).kind, "manage")
  assert.equal(planAction(PLANS[0], go).href, "https://ko-fi.com/account/")
  assert.equal(planAction(PLANS[1], go).kind, "current")
  assert.equal(planAction(PLANS[2], go).label, "Upgrade to Plus")
  assert.equal(planAction(PLANS[3], go).label, "Upgrade to Pro")

  const pro = state({ currentPlan: "pro", primaryPlanId: null })
  assert.equal(planAction(PLANS[1], pro).kind, "manage")
  assert.equal(planAction(PLANS[2], pro).kind, "manage")
  assert.equal(planAction(PLANS[3], pro).kind, "current")
})

test("a Plus member is offered Pro as the only primary upgrade", () => {
  const plus = state({ currentPlan: "plus", primaryPlanId: "pro" })
  assert.equal(planAction(PLANS[0], plus).kind, "manage")
  assert.equal(planAction(PLANS[1], plus).kind, "manage")
  assert.equal(planAction(PLANS[2], plus).kind, "current")
  const pro = planAction(PLANS[3], plus)
  assert.equal(pro.kind, "checkout")
  assert.equal(pro.label, "Upgrade to Pro")
  assert.equal(pro.primary, true)
})

test("a lapsed membership is renewed first, not cross-sold over it", () => {
  const go = state({
    currentPlan: "free",
    planStatus: "expired",
    lapsedPlan: "go",
    primaryPlanId: "go",
  })
  const renew = planAction(PLANS[1], go)
  assert.equal(renew.kind, "checkout")
  assert.equal(renew.label, "Renew Go")
  assert.equal(renew.primary, true)
  assert.equal(planAction(PLANS[2], go).primary, false)

  const plus = state({
    currentPlan: "free",
    planStatus: "expired",
    lapsedPlan: "plus",
    primaryPlanId: "plus",
  })
  assert.equal(planAction(PLANS[2], plus).label, "Renew Plus")
  assert.equal(planAction(PLANS[2], plus).primary, true)
})

test("unavailable checkout links and missing manage links disable honestly", () => {
  const noPlusCheckout = PLANS.map((plan) =>
    plan.id === "plus" ? { ...plan, checkout: null } : plan
  )
  const primary = choosePrimaryPlanId(noPlusCheckout, state())
  assert.equal(primary, "go")
  assert.equal(
    planAction(noPlusCheckout[2], state({ primaryPlanId: primary })).kind,
    "unavailable"
  )

  const noManage = state({
    currentPlan: "go",
    primaryPlanId: "plus",
    manageUrl: null,
  })
  const manage = planAction(PLANS[0], noManage)
  assert.equal(manage.kind, "manage")
  assert.equal(manage.disabled, true)
})

test("pending checkout is marked on the button without changing the action", () => {
  const pending = state({ pendingPlan: "plus" })
  const action = planAction(PLANS[2], pending)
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
      lapsedPlan: "go",
    }),
    "go"
  )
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
    "go"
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
  assert.equal(planIsUpgrade("plus", "go"), true)
  assert.equal(planIsUpgrade("go", "plus"), false)
  assert.equal(planIsUpgrade("pro", "free"), true)
  assert.equal(planIsUpgrade("free", "free"), false)
})
