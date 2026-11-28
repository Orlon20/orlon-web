// CSRF regression tests. Run against a local dev or production server:
//   BASE_URL=http://localhost:3001 npm run test:security
// They never submit credentials and never reach a model (invalid bodies are
// used to prove a request got *past* the guard without spending quota).
import assert from "node:assert/strict"
import { test } from "node:test"

const BASE = process.env.BASE_URL || "http://localhost:3001"
const SAME = new URL(BASE).origin
const EVIL = "https://evil.example"

async function csrfCookie() {
  const response = await fetch(`${BASE}/api/csrf`)
  const raw = response.headers.get("set-cookie") || ""
  const token = /csrf_token=([^;]+)/.exec(raw)?.[1]
  assert.ok(token, "GET /api/csrf should set a csrf_token cookie")
  return decodeURIComponent(token)
}

const post = (path, headers = {}, body = "{}") =>
  fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
  })

test("cross-origin writes to API routes are rejected", async () => {
  for (const path of ["/api/chat", "/api/create-chat", "/api/user-preferences", "/api/orlon/account/logout"]) {
    const response = await post(path, { Origin: EVIL })
    assert.equal(response.status, 403, `${path} should block a forged Origin`)
  }
})

test("Sec-Fetch-Site cross-site writes are rejected even without Origin", async () => {
  const response = await post("/api/create-chat", { "Sec-Fetch-Site": "cross-site" })
  assert.equal(response.status, 403)
})

test("opaque (null) origins are rejected", async () => {
  const response = await post("/api/create-chat", { Origin: "null" })
  assert.equal(response.status, 403)
})

test("streaming chat endpoint still accepts same-origin requests", async () => {
  // An empty body fails validation (400) *after* the guard: no model call.
  const response = await post("/api/chat", { Origin: SAME, "Sec-Fetch-Site": "same-origin" })
  assert.notEqual(response.status, 403)
  assert.equal(response.status, 400)
})

test("safe methods are never blocked", async () => {
  const response = await fetch(`${BASE}/api/models`, { headers: { Origin: EVIL } })
  assert.equal(response.status, 200)
})

test("account writes require a CSRF token that matches the cookie", async () => {
  const token = await csrfCookie()
  const same = { Origin: SAME, "Sec-Fetch-Site": "same-origin" }

  const missing = await post("/api/orlon/account/logout", same)
  assert.equal(missing.status, 403, "no token")

  const forged = await post("/api/orlon/account/logout", {
    ...same,
    Cookie: `csrf_token=${encodeURIComponent(token)}`,
    "x-csrf-token": "abc:def",
  })
  assert.equal(forged.status, 403, "invalid token")

  const other = await csrfCookie()
  const mismatched = await post("/api/orlon/account/logout", {
    ...same,
    Cookie: `csrf_token=${encodeURIComponent(token)}`,
    "x-csrf-token": other,
  })
  assert.equal(mismatched.status, 403, "valid token from another cookie")

  const ok = await post("/api/orlon/account/logout", {
    ...same,
    Cookie: `csrf_token=${encodeURIComponent(token)}`,
    "x-csrf-token": token,
  })
  assert.equal(ok.status, 200, "legitimate request")
})

test("sign-in with a valid token reaches validation without credentials", async () => {
  const token = await csrfCookie()
  const response = await post(
    "/api/orlon/account/login",
    {
      Origin: SAME,
      "Sec-Fetch-Site": "same-origin",
      Cookie: `csrf_token=${encodeURIComponent(token)}`,
      "x-csrf-token": token,
    },
    "{}"
  )
  assert.equal(response.status, 400, "empty credentials are rejected locally, never sent upstream")
})
