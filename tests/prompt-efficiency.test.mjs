import assert from "node:assert/strict"
import test from "node:test"
import { buildOrlonInstructions, buildSystemPrompt, estimateTokens } from "../lib/prompt/build.ts"

test("system prompt stays cache-stable across minutes for non-time-sensitive queries", () => {
  const t1 = new Date("2026-11-30T10:01:00Z")
  const t2 = new Date("2026-11-30T10:47:00Z")
  const messages = [{ role: "user", content: "Explain how TCP congestion control works." }]

  const p1 = buildSystemPrompt({ messages, now: t1, timeZone: "UTC", complexity: "medium" })
  const p2 = buildSystemPrompt({ messages, now: t2, timeZone: "UTC", complexity: "medium" })

  assert.equal(p1.standing, p2.standing)
  assert.equal(p1.turn, p2.turn)
  assert.match(p1.turn, /Today is Monday 30 November 2026 \(UTC\)\./)
})

test("system prompt includes exact time when user asks a time-of-day question", () => {
  const now = new Date("2026-11-30T14:25:00Z")
  const messages = [{ role: "user", content: "What time is it right now?" }]

  const prompt = buildSystemPrompt({ messages, now, timeZone: "UTC", complexity: "low" })
  assert.match(prompt.turn, /14:25 \(UTC\)/)
})

test("trivial greeting omits dynamic date and redundant worker instructions", () => {
  const messages = [{ role: "user", content: "hi" }]
  const prompt = buildSystemPrompt({ messages, complexity: "low", search: false })

  assert.equal(prompt.turn, "")
  assert.ok(estimateTokens(prompt.standing) < 620)

  const workerInstructions = buildOrlonInstructions({
    search: false,
    latest: "hi",
    previousAnswer: "",
    complexity: "low",
  })
  assert.equal(workerInstructions, "")
})

test("non-trivial worker turns still receive behavioral instructions", () => {
  const workerInstructions = buildOrlonInstructions({
    search: false,
    latest: "Compare PostgreSQL and SQLite for an edge-deployed SaaS app.",
    previousAnswer: "",
    complexity: "medium",
  })
  assert.match(workerInstructions, /Latest request first/)
})
