import assert from "node:assert/strict"
import { test } from "node:test"
import { sameOrigin } from "../lib/admin/request.ts"

const request = (headers) =>
  new Request("https://orlon.org/api/admin/auth/mfa/verify", {
    method: "POST",
    headers,
  })

test("same-origin requests are accepted even after a host rewrite", () => {
  assert.equal(sameOrigin(request({ "sec-fetch-site": "same-origin" })), true)
  assert.equal(
    sameOrigin(
      request({
        origin: "https://admin.orlon.org",
        host: "orlon.org",
      })
    ),
    true
  )
  assert.equal(
    sameOrigin(
      request({
        origin: "https://admin.orlon.org",
        host: "admin.orlon.org",
        "x-forwarded-host": "orlon.org",
      })
    ),
    true
  )
  assert.equal(
    sameOrigin(
      request({
        origin: "https://orlon.org",
        host: "orlon.org",
      })
    ),
    true
  )
})

test("cross-site and mismatched origins are rejected", () => {
  assert.equal(sameOrigin(request({ "sec-fetch-site": "cross-site" })), false)
  assert.equal(sameOrigin(request({ "sec-fetch-site": "same-site" })), false)
  assert.equal(
    sameOrigin(
      request({
        origin: "https://evil.example",
        host: "orlon.org",
      })
    ),
    false
  )
  assert.equal(sameOrigin(request({})), false)
})
