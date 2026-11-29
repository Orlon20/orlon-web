// A conversation is a list of distinct messages.
//
// Pressing Enter once sent one request but showed the turn twice, because the
// composer's optimistic preview and the SDK's copy of the same message both
// reached a write under one id. `uniqueIds` used to "fix" that by renaming the
// duplicate, which turned the bug into two permanent messages. These tests hold
// the invariant at the two places that matter: every write, and the render.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

const api = read("lib/chat-store/messages/api.ts")
const provider = read("lib/chat-store/messages/provider.tsx")
const core = read("app/components/chat/use-chat-core.ts")

test("onePerId keeps the last copy of each id, in order", async () => {
  const { onePerId } = await import("../lib/chat-store/messages/dedupe.ts")
  const a = { id: "a", role: "user", content: "first" }
  const b = { id: "b", role: "assistant", content: "reply" }
  const aLater = { id: "a", role: "user", content: "first, streamed further" }

  const unique = onePerId([a, b, aLater])
  assert.equal(unique.length, 2)
  assert.deepEqual(
    unique.map((m) => m.id),
    ["a", "b"],
    "order follows first appearance"
  )
  assert.equal(unique[0].content, "first, streamed further", "the later copy wins")
})

test("onePerId returns the same array when there is nothing to remove", async () => {
  const { onePerId } = await import("../lib/chat-store/messages/dedupe.ts")
  const list = [
    { id: "a", role: "user", content: "x" },
    { id: "b", role: "assistant", content: "y" },
  ]
  // Identity matters: the store compares arrays to decide whether to re-render.
  assert.equal(onePerId(list), list)
})

test("every write to the message store is deduplicated", () => {
  // cacheMessages, addMessage and setMessages are the three write paths.
  for (const fn of ["cacheMessages", "addMessage", "setMessages"]) {
    const start = api.indexOf(`export async function ${fn}(`)
    assert.ok(start > 0, `${fn} must exist`)
    const body = api.slice(start, start + 900)
    assert.match(body, /onePerId\(/, `${fn} must go through onePerId`)
  }
})

test("adding a message that is already stored replaces it instead of appending", () => {
  const start = provider.indexOf("const cacheAndAddMessage")
  const body = provider.slice(start, start + 1200)
  assert.match(body, /findIndex/)
  // An unchanged message short-circuits: no write, no new array.
  assert.match(body, /prev\[at\] === message/)
  // A changed one is replaced in place, under the same id.
  assert.match(body, /updated\[at\] = message/)
  // And a new one is appended only after that check.
  const guardAt = body.indexOf("findIndex")
  const appendAt = body.indexOf("[...prev, message]")
  assert.ok(guardAt >= 0 && appendAt > guardAt, "the append comes after the check")
})

test("reading a conversation never renames a duplicate into a second message", () => {
  const start = provider.indexOf("function uniqueIds")
  const body = provider.slice(start, start + 500)
  assert.match(body, /new Map/)
  // Renaming a duplicate was the old behaviour and made the bug permanent.
  assert.ok(!/generateUUID/.test(body), "uniqueIds must not mint new ids")
})

test("the rendered conversation is deduplicated too", () => {
  const start = core.indexOf("const visibleMessages = useMemo")
  const body = core.slice(start, start + 700)
  assert.match(body, /onePerId\(list\)/)
})

test("the preview is not shown beside the SDK's copy of the same message", () => {
  const start = core.indexOf("const visibleMessages = useMemo")
  const body = core.slice(start, start + 700)
  // The preview is only added when the SDK has not produced that id yet.
  assert.match(body, /messages\.some\(\(message\) => message\.id === pendingMessage\.id\)/)
})
