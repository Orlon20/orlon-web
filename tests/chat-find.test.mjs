import assert from "node:assert/strict"
import test from "node:test"
import { findInChat } from "../lib/chat-store/messages/find.ts"
import { ORLON_ANNOTATION } from "../lib/orlon/chat-annotations.ts"

test("conversation search finds literal punctuation and preserves the matching text", () => {
  const messages = [
    { id: "one", role: "user", content: "Try [A+B] here." },
    { id: "two", role: "assistant", content: "Use a different value." },
    { id: "internal", role: "system", content: "Don't return [A+B]." },
  ]
  assert.deepEqual(findInChat(messages, "  [a+b]  "), [
    { id: "one", role: "user", before: "Try ", match: "[A+B]", after: " here." },
  ])
  assert.deepEqual(findInChat(messages, "  "), [])
})

test("conversation search indexes the displayed reply instead of the discarded draft", () => {
  const messages = [{
    id: "answer",
    role: "assistant",
    content: "Discarded words",
    annotations: [{ type: ORLON_ANNOTATION.done, content: "Keep these\n\nrevised words." }],
  }]
  assert.deepEqual(findInChat(messages, "discarded"), [])
  assert.equal(findInChat(messages, "These revised")[0]?.match, "these revised")
})
