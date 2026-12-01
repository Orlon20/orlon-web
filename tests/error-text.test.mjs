/**
 * Upstream error text must not carry credentials or provider internals into a
 * response body, a stored message or a log line.
 */
import assert from "node:assert/strict"
import { test } from "node:test"

const { redact, safeUpstreamMessage } = await import("../lib/orlon/error-text.ts")

test("keys, bearer tokens and signed query values are removed", () => {
  const raw =
    "Incorrect API key provided: sk-proj-AbCdEf1234567890XyZ. Header was Bearer eyJhbGciOiJIUzI1NiJ9.abc.def. " +
    "See https://api.example.com/v1?api_key=SUPERSECRETVALUE&x=1"
  const out = redact(raw)
  assert.doesNotMatch(out, /sk-proj/)
  assert.doesNotMatch(out, /eyJhbGciOiJIUzI1NiJ9/)
  assert.doesNotMatch(out, /SUPERSECRETVALUE/)
  assert.match(out, /\[redacted\]|\[key\]/)
})

test("stack frames and internal paths are removed", () => {
  const out = redact(
    "TypeError: fetch failed\n    at async /app/node_modules/@ai-sdk/openai/dist/index.mjs:1:2"
  )
  assert.doesNotMatch(out, /at async/)
  assert.doesNotMatch(out, /node_modules/)
})

test("a short message written for the person is kept", () => {
  assert.equal(
    safeUpstreamMessage("You have used today's messages. Try again tomorrow.", { status: 429 }),
    "You have used today's messages. Try again tomorrow."
  )
  assert.equal(
    safeUpstreamMessage("Sign in to continue.", { status: 401 }),
    "Sign in to continue."
  )
})

test("provider payloads are replaced, not shown", () => {
  const raw =
    '{"error":{"message":"Provider returned error","metadata":{"raw":"upstream failed","provider_name":"SomeProvider"}}}'
  const out = safeUpstreamMessage(raw, { status: 502 })
  assert.equal(out, "The model service didn't respond properly. Try again.")
  assert.doesNotMatch(out, /Provider returned error/)
})

test("a status chooses a useful sentence", () => {
  assert.match(safeUpstreamMessage("boom", { status: 503 }), /temporarily unavailable/i)
  assert.match(safeUpstreamMessage("boom", { status: 504 }), /timed out/i)
  assert.match(safeUpstreamMessage("boom", { status: 413 }), /too long/i)
  assert.equal(safeUpstreamMessage("boom", { status: 418 }), "The model service couldn't finish that request. Try again.")
})

test("usage codes keep their own wording but never a key", () => {
  assert.equal(
    safeUpstreamMessage("You've reached today's limit.", { code: "DAILY_LIMIT_REACHED" }),
    "You've reached today's limit."
  )
  // Even for a product code, a leaked credential is stripped.
  const leaked = safeUpstreamMessage("Limit reached (key sk-live-abcdefgh12345678)", {
    code: "DAILY_LIMIT_REACHED",
  })
  assert.doesNotMatch(leaked, /sk-live/)
})

test("an empty or missing message still gives a sentence", () => {
  assert.equal(safeUpstreamMessage(undefined, {}), "The model service couldn't finish that request. Try again.")
  assert.equal(safeUpstreamMessage("", { status: 500 }), "The model service had a problem. Try again.")
})
