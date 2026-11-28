import assert from "node:assert/strict"
import { test } from "node:test"

const { normalizeError } = await import("../lib/errors.ts")

test("Discover provider failures use Discover language", () => {
  const error = normalizeError({
    surface: "discover",
    requestId: "discover-home",
    raw: "model_not_available",
    code: "model_unavailable",
    status: 503,
  })
  assert.equal(error.category, "provider")
  assert.equal(error.title, "Discover is temporarily unavailable")
  assert.match(error.message, /opportunity feed/i)
  assert.doesNotMatch(`${error.title} ${error.message}`, /model/i)
  assert.equal(error.retry, true)
})

test("Chat provider failures keep the model language", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "chat-1",
    code: "provider_unavailable",
    status: 503,
  })
  assert.equal(error.title, "This model is temporarily unavailable")
  assert.match(error.message, /choose another model/i)
})
