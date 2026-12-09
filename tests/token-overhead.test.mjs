import assert from "node:assert/strict"
import test from "node:test"
import { budgetMessages } from "../lib/orlon/context.ts"
import { buildSystemPrompt, selectUiKinds } from "../lib/prompt/build.ts"
import { estimateTextTokens } from "../lib/orlon/token-budget.ts"

test("unrelated greetings do not inherit old widget schemas", () => {
  const previous = '```orlon-ui\n{"v":1,"type":"chart"}\n```'
  assert.deepEqual(selectUiKinds("hello", previous), [])
  assert.ok(selectUiKinds("make it shorter", previous).includes("chart"))
})

test("low-complexity date requests retain the current date", () => {
  const prompt = buildSystemPrompt({
    messages: [{ role: "user", content: "What day is it?" }],
    complexity: "low",
    now: new Date("2026-11-30T10:00:00Z"),
    timeZone: "UTC",
  })
  assert.match(prompt.turn, /30 November 2026/)
})

test("history budget preserves the latest messages and trims old bulky context", () => {
  const messages = Array.from({ length: 18 }, (_, i) => ({
    role: i % 2 ? "assistant" : "user",
    content: "x".repeat(12000) + i,
  }))
  messages.push({ role: "user", content: "Keep this exact latest request." })
  const result = budgetMessages(messages)
  assert.deepEqual(result.slice(-4), messages.slice(-4))
  assert.ok(result.reduce((n, m) => n + estimateTextTokens(m.content) + 8, 0) <= 24000)
})

test("trimmed history still alternates roles for providers that require it", () => {
  // Anthropic rejects two user turns in a row, so the window must start on a
  // user message and alternate from there.
  const messages = Array.from({ length: 30 }, (_, i) => ({
    role: i % 2 ? "assistant" : "user",
    content: `${i}: ${"y".repeat(2000)}`,
  }))
  messages.push({ role: "user", content: "final question" })
  const result = budgetMessages(messages, 3000)
  assert.equal(result[0].role, "user")
  for (let i = 1; i < result.length; i++) {
    assert.notEqual(result[i].role, result[i - 1].role, `roles repeat at ${i}`)
  }
  assert.equal(result.at(-1).content, "final question")
})
