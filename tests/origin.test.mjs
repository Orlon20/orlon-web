import assert from "node:assert/strict"
import { createHash, randomBytes } from "node:crypto"
import { test } from "node:test"

process.env.CSRF_SECRET = "same-origin-test-secret"

const { assertSameOrigin } = await import("../lib/orlon/session.ts")

const raw = randomBytes(16).toString("hex")
const token = `${raw}:${createHash("sha256").update(`${raw}${process.env.CSRF_SECRET}`).digest("hex")}`

function request(origin, host, { csrf = token } = {}) {
  const headers = new Headers({
    origin,
    host,
    "sec-fetch-site": "same-origin",
  })
  if (csrf) {
    headers.set("x-csrf-token", csrf)
    headers.set("cookie", `csrf_token=${encodeURIComponent(csrf)}`)
  }
  return {
    url: "http://localhost:3001/api/orlon/account/login",
    headers,
  }
}

test("a LAN host is accepted even when Next reports an internal URL", () => {
  const lan = "http://192.168.0.13:3001"
  assert.equal(assertSameOrigin(request(lan, "192.168.0.13:3001")), null)
})

test("a forwarded host is accepted", () => {
  const origin = "https://orlon.org"
  const headers = request(origin, "localhost:3001")
  headers.headers.set("x-forwarded-host", "orlon.org")
  assert.equal(assertSameOrigin(headers), null)
})

test("a different origin is rejected", () => {
  assert.equal(
    assertSameOrigin(request("https://evil.example", "192.168.0.13:3001")),
    "Open Orlon to continue."
  )
})

test("a mismatched or missing CSRF token is rejected", () => {
  assert.equal(
    assertSameOrigin(
      request("http://localhost:3001", "localhost:3001", { csrf: null })
    ),
    "Your session expired. Refresh the page and try again."
  )
})
