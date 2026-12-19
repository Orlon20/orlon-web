import assert from "node:assert/strict"
import { createHash, randomBytes } from "node:crypto"
import { test } from "node:test"

process.env.CSRF_SECRET = "verify-route-csrf-secret"
process.env.ORLON_API_BASE_URL = "http://orlon.test"

const ORIGIN = "http://localhost:3000"
const OLD_TOKEN = "a".repeat(48)
const NEW_TOKEN = "b".repeat(48)
const raw = randomBytes(16).toString("hex")
const csrf = `${raw}:${createHash("sha256").update(`${raw}verify-route-csrf-secret`).digest("hex")}`

const BASE_USER = {
  username: "jamesonmakos1",
  created: 1797565577865,
  name: null,
  email: "jaysengreen1543@icloud.com",
  plan: "free",
  planStatus: "free",
  planUntil: null,
  planSource: null,
  verified: false,
  membershipEmailVerified: false,
  membershipEmailVerificationAvailable: true,
}

const UPDATED_USER = {
  ...BASE_USER,
  plan: "plus",
  planStatus: "active",
  planUntil: Date.now() + 30 * 86400000,
  planSource: "kofi",
  verified: true,
  membershipEmailVerified: true,
}

function request(token) {
  return new Request(`${ORIGIN}/api/orlon/account/verify`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "sec-fetch-site": "same-origin",
      "x-csrf-token": csrf,
      "content-type": "application/json",
      "cf-connecting-ip": "203.0.113.9",
      cookie: `csrf_token=${encodeURIComponent(csrf)}; orlon_session=${token}`,
    },
    body: JSON.stringify({ action: "check", code: "123456" }),
  })
}

test("verifying an already signed-in account accepts the Worker's fresh session and plan", async () => {
  const calls = []
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url)
    calls.push({
      path: url.pathname,
      method: init.method,
      auth: new Headers(init.headers).get("authorization"),
      body: init.body ? JSON.parse(init.body) : null,
    })
    if (url.pathname === "/v1/auth/verify/check") {
      return Response.json({
        ok: true,
        verified: true,
        token: NEW_TOKEN,
        user: UPDATED_USER,
      })
    }
    return Response.json({ error: "unexpected" }, { status: 500 })
  }

  const route = await import("../app/api/orlon/account/verify/route.ts")
  const response = await route.POST(request(OLD_TOKEN))
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.state, "signedIn")
  assert.equal(body.user.username, "jamesonmakos1")
  assert.equal(body.user.plan, "plus")
  assert.equal(body.user.verified, true)
  assert.equal(body.user.membershipEmailVerified, true)
  assert.deepEqual(calls, [
    {
      path: "/v1/auth/verify/check",
      method: "POST",
      auth: `Bearer ${OLD_TOKEN}`,
      body: { code: "123456" },
    },
  ])
  const cookies = response.headers.getSetCookie()
  assert.ok(
    cookies.some((cookie) => cookie.startsWith(`orlon_session=${NEW_TOKEN};`)),
    "the browser receives the fresh session cookie"
  )
})

test("verifying a signed-in account works when the Worker returns only ok/verified", async () => {
  const token = "c".repeat(48)
  const calls = []
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url)
    calls.push({
      path: url.pathname,
      auth: new Headers(init.headers).get("authorization"),
    })
    if (url.pathname === "/v1/auth/verify/check") {
      return Response.json({ ok: true, verified: true })
    }
    if (url.pathname === "/v1/auth/me") {
      return Response.json({ user: UPDATED_USER })
    }
    return Response.json({ error: "unexpected" }, { status: 500 })
  }

  const route = await import("../app/api/orlon/account/verify/route.ts")
  const response = await route.POST(request(token))
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.state, "signedIn")
  assert.equal(body.user.plan, "plus")
  assert.equal(body.user.membershipEmailVerified, true)
  assert.deepEqual(calls, [
    { path: "/v1/auth/verify/check", auth: `Bearer ${token}` },
    { path: "/v1/auth/me", auth: `Bearer ${token}` },
  ])
  const cookies = response.headers.getSetCookie()
  assert.ok(
    cookies.every((cookie) => !cookie.startsWith("orlon_session=")),
    "the existing session stays valid"
  )
})
