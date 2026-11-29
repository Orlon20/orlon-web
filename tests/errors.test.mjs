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

test("an exhausted picture allowance is shown as image usage, not rate limiting", () => {
  const error = normalizeError({
    surface: "image",
    requestId: "image-usage-1",
    code: "image_limit",
    status: 429,
    raw: "You've used today's pictures. They come back tomorrow.",
  })
  assert.equal(error.category, "usage")
  assert.match(error.title, /image usage limit/i)
  assert.match(error.message, /picture allowance/i)
  assert.equal(error.action, "plans")
  assert.equal(error.retry, false)
})

test("image capacity names the real problem instead of a generic failure", () => {
  const error = normalizeError({
    surface: "image",
    requestId: "image-capacity-1",
    code: "image_capacity",
    status: 503,
    raw: "Pictures are temporarily at capacity.",
  })
  assert.equal(error.category, "image")
  assert.match(error.title, /capacity/i)
  assert.match(error.message, /few minutes/i)
  assert.equal(error.retry, true)
})

test("a model missing from the plan is not offered as a retry", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "plan-model-1",
    code: "invalid_request",
    status: 400,
    raw: "That model isn’t available on your plan.",
  })
  assert.equal(error.category, "model")
  assert.match(error.title, /model/i)
  assert.match(error.message, /choose another model/i)
  assert.equal(error.retry, false)
})

test("a per-model message limit is not reported as rate limiting", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "model-limit-1",
    code: "model_limit",
    status: 429,
    raw: "You’ve used your 10 messages today on this model.",
  })
  assert.equal(error.category, "model")
  assert.match(error.title, /model is at its limit/i)
  assert.equal(error.retry, false)
  assert.equal(error.retryAfterMs, 0)
})

test("a stalled stream is a retryable connection problem", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "stalled-1",
    code: "stalled",
    status: 504,
  })
  assert.equal(error.category, "connection")
  assert.match(error.title, /answer stopped/i)
  assert.equal(error.retry, true)
})

test("a backend stream failure is named instead of falling to unknown", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "stream-failed-1",
    raw: "Something went wrong. Try again.",
    code: "",
    status: 0,
  })
  assert.equal(error.category, "provider")
  assert.match(error.title, /couldn.t finish/i)
  assert.equal(error.retry, true)
})

test("the pipeline's own stream failure uses the same specific message", () => {
  const error = normalizeError({
    surface: "chat",
    requestId: "stream-failed-2",
    code: "stream_failed",
  })
  assert.equal(error.category, "provider")
  assert.match(error.message, /choose another model/i)
})

test("the image worker's signed-out response prompts sign-in without offering a retry", () => {
  const error = normalizeError({
    surface: "image",
    requestId: "guest-image",
    code: "signed_out",
  })
  assert.equal(error.title, "Sign in to create images")
  assert.equal(error.action, "signin")
  assert.equal(error.retry, false)
})
