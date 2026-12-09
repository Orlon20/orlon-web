// A finished reply is saved exactly as it finished.
//
// Reported: an answer looks complete while it streams, then comes back cut
// short after a refresh.
//
// Cause: `useChat` batches message updates with `experimental_throttle`
// (throttleit). The last update before the stream ends is deferred by a timer,
// but the SDK sets `status` to "ready" synchronously when the stream closes.
// The chat saved its conversation when status settled, so it wrote the last
// *rendered* snapshot: without the final text, and without the `orlon-done`
// annotation that carries Orlon's corrected final reply. The deferred update
// then rendered the full answer on screen, and nothing saved it again.
//
// These tests reproduce the race with the same throttle the SDK uses, then hold
// the fix: the save merges in the message `onFinish` received (always complete)
// and saves once more after the throttle window has flushed.
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const require = createRequire(import.meta.url)
const throttle = require("throttleit")
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const user = { id: "u1", role: "user", content: "Explain TCP" }
const done = { type: "orlon-done", content: "Full corrected answer." }

test("the race: status settles before the last throttled update lands", async () => {
  let rendered = []
  const mutate = throttle((next) => {
    rendered = next
  }, 32)
  // Two deltas inside one throttle window, then the stream closes.
  mutate([user, { id: "a1", role: "assistant", content: "TCP is" }])
  mutate([user, { id: "a1", role: "assistant", content: "TCP is a reliable transport.", annotations: [done] }])
  // What the old settle effect saved, at the moment status became "ready":
  const savedAtSettle = rendered
  assert.equal(savedAtSettle[1].content, "TCP is")
  assert.equal(savedAtSettle[1].annotations, undefined)
  await wait(60)
  // ...and what the person saw a moment later.
  assert.equal(rendered[1].content, "TCP is a reliable transport.")
})

test("withFinishedReply replaces a stale copy with the finished message", async () => {
  const { withFinishedReply } = await import("../lib/chat-store/messages/settle.ts")
  const stale = [user, { id: "a1", role: "assistant", content: "TCP is" }]
  const finished = { id: "a1", role: "assistant", content: "TCP is a reliable transport.", annotations: [done] }
  const saved = withFinishedReply(stale, finished)
  assert.equal(saved.length, 2)
  assert.equal(saved[0], user)
  assert.equal(saved[1], finished)
})

test("withFinishedReply appends a reply the snapshot never rendered", async () => {
  const { withFinishedReply } = await import("../lib/chat-store/messages/settle.ts")
  const finished = { id: "a1", role: "assistant", content: "Hi." }
  assert.deepEqual(withFinishedReply([user], finished), [user, finished])
})

test("withFinishedReply leaves the list alone without a finished reply", async () => {
  const { withFinishedReply } = await import("../lib/chat-store/messages/settle.ts")
  const list = [user]
  assert.equal(withFinishedReply(list, null), list)
})

test("withFinishedReply never resurrects a reply that was removed", async () => {
  const { withFinishedReply } = await import("../lib/chat-store/messages/settle.ts")
  // The person regenerated after it finished: the old reply was replaced by a
  // new one. The old finished message must not come back beside it.
  const finished = { id: "a1", role: "assistant", content: "Old." }
  const later = [user, { id: "a2", role: "assistant", content: "New." }]
  assert.equal(withFinishedReply(later, finished), later)
})

test("the chat saves the finished reply, and again after the throttle flushes", () => {
  const core = read("app/components/chat/use-chat-core.ts")
  assert.match(core, /finishedReplyRef\.current = m/)
  assert.match(core, /withFinishedReply\(/)
  // A second save after the throttle window catches stops and errors, where
  // onFinish never runs but the last text still arrives late.
  assert.match(core, /SETTLE_FLUSH_MS/)
  const throttleMs = Number(/experimental_throttle:\s*(\d+)/.exec(core)?.[1])
  const flushMs = Number(/const SETTLE_FLUSH_MS = (\d+)/.exec(core)?.[1])
  assert.ok(flushMs > throttleMs * 2, "the late save must land after the trailing throttle update")
})

test("a reply saved short on this device is mended from Orlon's copy", async () => {
  const { repairedReplies, shownText } = await import("../lib/orlon/reply-repair.ts")
  const full = "TCP is a reliable, ordered, connection-oriented transport protocol."
  const local = [
    user,
    { id: "a1", role: "assistant", content: "TCP is", annotations: [{ type: "orlon-turn", conversationId: "c1" }, { type: "orlon-done", messageId: "srv-1" }] },
  ]
  const mended = repairedReplies(local, [{ id: "srv-1", role: "assistant", content: full }])
  assert.ok(mended)
  assert.equal(mended[0], user)
  assert.equal(shownText(mended[1]), full)
})

test("mending never shortens or touches an unrelated reply", async () => {
  const { repairedReplies } = await import("../lib/orlon/reply-repair.ts")
  const local = [
    { id: "a1", role: "assistant", content: "A complete answer with an image block added here.", annotations: [{ type: "orlon-done", messageId: "srv-1" }] },
    { id: "a2", role: "assistant", content: "No Orlon id.", annotations: [] },
  ]
  assert.equal(repairedReplies(local, [{ id: "srv-1", role: "assistant", content: "A complete answer." }]), null)
  assert.equal(repairedReplies(local, [{ id: "other", role: "assistant", content: "x".repeat(500) }]), null)
})
