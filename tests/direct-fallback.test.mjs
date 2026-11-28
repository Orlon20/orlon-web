import assert from "node:assert/strict"
import { test } from "node:test"
import { shouldUseDirectChat } from "../app/api/chat/direct-fallback.ts"

test("a missing or unreachable private pipeline uses the public chat API", () => {
  assert.equal(shouldUseDirectChat({ type: "error", status: 404 }), true)
  assert.equal(shouldUseDirectChat({ type: "error", status: 503 }), true)
  assert.equal(
    shouldUseDirectChat({ type: "error", status: 503, code: "unreachable" }),
    true
  )
  assert.equal(
    shouldUseDirectChat({ type: "error", status: 503, code: "fetch_failed" }),
    true
  )
})

test("plan, limit and provider failures never bypass the private pipeline", () => {
  for (const code of [
    "guest_limit",
    "usage_limit",
    "plan_required",
    "signed_out",
    "platform_busy",
    "upstream",
    "stalled",
  ]) {
    assert.equal(
      shouldUseDirectChat({ type: "error", status: 503, code }),
      false
    )
  }
  assert.equal(shouldUseDirectChat({ type: "error", status: 403 }), false)
  assert.equal(shouldUseDirectChat({ type: "error", status: 500 }), false)
  assert.equal(shouldUseDirectChat({ type: "response" }), false)
})
