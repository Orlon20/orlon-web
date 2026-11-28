import assert from "node:assert/strict"
import { test } from "node:test"

const { checkAttempt, clearFailures, noteFailure } = await import(
  "../lib/admin/rate-limit.ts"
)

test("a scoped key blocks after eight attempts and can be cleared", () => {
  const key = "test:rate-limit:block"
  for (let i = 0; i < 8; i++) {
    assert.equal(checkAttempt(key).blocked, false)
  }
  const blocked = checkAttempt(key)
  assert.equal(blocked.blocked, true)
  assert.ok(blocked.retryAfter > 0)

  clearFailures(key)
  assert.equal(checkAttempt(key).blocked, false)
})

test("failures slow the same scoped key down", () => {
  const key = "test:rate-limit:delay"
  assert.equal(checkAttempt(key).blocked, false)
  assert.equal(noteFailure(key), 200)
  assert.equal(noteFailure(key), 400)
  assert.equal(noteFailure("test:rate-limit:other"), 0)
  clearFailures(key)
})
