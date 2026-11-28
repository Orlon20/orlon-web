import assert from "node:assert/strict"
import { test } from "node:test"
import {
  CURRENT_TERMS_VERSION,
  hasCurrentTerms,
  readTermsCookie,
  termsCookie,
} from "../lib/orlon/terms.ts"

test("terms acceptance is versioned and only the current version counts", () => {
  assert.equal(CURRENT_TERMS_VERSION, "2026-11-18.1")
  assert.equal(hasCurrentTerms(CURRENT_TERMS_VERSION), true)
  assert.equal(hasCurrentTerms(encodeURIComponent(CURRENT_TERMS_VERSION)), true)
  assert.equal(hasCurrentTerms("2026-01-01.1"), false)
  assert.equal(hasCurrentTerms(null), false)
  assert.equal(readTermsCookie("2026-11-18.1"), "2026-11-18.1")
})

test("the acceptance cookie is durable and same-site", () => {
  const cookie = termsCookie()
  assert.match(cookie, /^orlon_terms=2026-11-18\.1;/)
  assert.match(cookie, /Path=\//)
  assert.match(cookie, /Max-Age=31536000/)
  assert.match(cookie, /SameSite=Lax/)
})
