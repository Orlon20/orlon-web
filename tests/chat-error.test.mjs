import assert from "node:assert/strict"
import { test } from "node:test"
import {
  canAutoRetry,
  clientIdOf,
  describeChatError,
} from "../lib/chat-error.ts"

test("provider failures become a short, safe message", () => {
  const error = describeChatError({
    phase: "reply",
    raw: "503 provider_unavailable: upstream failed with sk-secret-123",
    code: "provider_unavailable",
  })
  assert.equal(error.category, "provider")
  assert.equal(error.retry, "reply")
  assert.match(error.message, /temporarily unavailable/i)
  assert.ok(!error.message.includes("sk-secret"))
  assert.ok(!error.message.includes("503"))
})

test("rate limits offer a retry without exposing the provider text", () => {
  const error = describeChatError({
    phase: "reply",
    raw: "429 Too Many Requests from upstream",
  })
  assert.equal(error.category, "rate_limit")
  assert.equal(error.retry, "reply")
  assert.ok(!error.message.includes("429"))
})

test("connection failures are the only automatic retry", () => {
  const reply = describeChatError({ phase: "reply", raw: "fetch failed" })
  const send = describeChatError({ phase: "send", raw: "fetch failed" })
  const provider = describeChatError({
    phase: "reply",
    raw: "service unavailable",
  })
  assert.equal(reply.category, "connection")
  assert.equal(canAutoRetry(reply), true)
  assert.equal(canAutoRetry(send), false)
  assert.equal(canAutoRetry(provider), false)
})

test("attachments point at editing, not retrying", () => {
  const error = describeChatError({
    phase: "send",
    raw: "This model can't see images. Pick another model.",
    code: "no_vision",
  })
  assert.equal(error.category, "attachment")
  assert.equal(error.retry, null)
  assert.equal(error.action, "edit")
})

test("subscription limits point at the plans page", () => {
  const error = describeChatError({
    phase: "reply",
    raw: "You have used today’s allowance. It resets at midnight UTC.",
  })
  assert.equal(error.category, "usage")
  assert.equal(error.retry, null)
  assert.equal(error.action, "plans")
})

test("guest chat limits ask for an account", () => {
  const error = describeChatError({
    phase: "send",
    raw: "Guests can keep 3 chats. Delete one to start another.",
    code: "guest_chat_limit",
  })
  assert.equal(error.category, "usage")
  assert.equal(error.action, "signin")
})

test("auth, context and message-length limits have the right way out", () => {
  assert.equal(
    describeChatError({ phase: "send", raw: "Sign in to use Deep Research." })
      .action,
    "signin"
  )
  assert.equal(
    describeChatError({
      phase: "reply",
      raw: "This conversation is too long. Start a new chat.",
    }).action,
    "new_chat"
  )
  const long = describeChatError({
    phase: "send",
    raw: "That message is too long. Keep it under 20,000 characters.",
  })
  assert.equal(long.category, "too_long")
  assert.equal(long.action, "edit")
})

test("the retry key is the same bounded id for the same message", () => {
  const id = "9e107d9d-372b-4c5f-a1f1-52f4d7b6f123"
  assert.equal(clientIdOf(id), id)
  assert.equal(clientIdOf(id), clientIdOf(id))
  assert.equal(clientIdOf("optimistic/id:42"), "optimisticid42")
  assert.equal(clientIdOf("short"), undefined)
  assert.equal(clientIdOf(undefined), undefined)
})

test("unknown failures are generic and carry a copyable reference", () => {
  const error = describeChatError({
    phase: "reply",
    raw: "Invalid chat request: internal row 42, account name",
  })
  assert.equal(error.category, "unknown")
  assert.equal(error.message, "Try again. If it keeps happening, pick another model.")
  assert.match(error.reference, /^ORL-[A-Z0-9]{8}$/)
  assert.ok(!error.message.includes("internal row"))
})

test("image chat errors surface mapped upstream codes cleanly", async () => {
  const { readFileSync } = await import("node:fs")
  const imageTs = readFileSync(
    new URL("../app/api/chat/image.ts", import.meta.url),
    "utf8"
  )
  assert.match(imageTs, /safeUpstreamMessage/)
  assert.doesNotMatch(imageTs, /"The image request could not be completed\."/)
})

test("generic file or image words without an attachment error preserve retry", () => {
  const err = describeChatError({
    phase: "send",
    raw: "Could not load user profile image cache right now",
  })
  assert.notEqual(err.category, "attachment")
  assert.ok(err.retry)
})

test("an extra reference image is an editable notice with no retry", () => {
  const err = describeChatError({
    phase: "send",
    raw: "Image generation can use one reference image. Remove the extra image and try again.",
    code: "image_reference_limit",
  })
  assert.equal(err.category, "attachment")
  assert.equal(err.title, "Use one reference image at a time")
  assert.equal(err.action, "edit")
  assert.equal(err.retry, null)
  assert.equal(err.retryAfterMs, 0)
})
