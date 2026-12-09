/**
 * Pre-token cost discipline.
 *
 * The time between pressing send and the first token is the part the app
 * controls. These tests pin the decisions that keep it short: trivial turns
 * skip memory, a low-complexity turn asks for light reasoning, and a stage
 * timer renders as a `Server-Timing` header without delaying the body.
 */
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)

const { wantsMemories, selectDirectMemories } = await import(
  "../lib/orlon/memory-server.ts"
)
const { classifyIntent, effortForTurn } = await import("../lib/orlon/intent.ts")
const { createTimer, serverTimingHeader } = await import(
  "../lib/orlon/timing.ts"
)

const memory = {
  enabled: true,
  history_enabled: true,
  items: [{ id: "1", text: "Prefers concise answers", project_id: null }],
}

test("a greeting never asks the server for saved notes", () => {
  assert.equal(wantsMemories("hey"), false)
  assert.equal(wantsMemories("thanks!"), false)
  assert.equal(wantsMemories("good morning"), false)
})

test("pure arithmetic never asks the server for saved notes", () => {
  assert.equal(wantsMemories("what is 2+2?"), false)
  assert.equal(wantsMemories("17% of 240"), false)
})

test("a real question still uses saved notes", () => {
  assert.equal(wantsMemories("what should I name my cat?"), true)
  assert.deepEqual(
    selectDirectMemories(memory, "what should I name my cat?", null, {
      complexity: "medium",
    }),
    ["Prefers concise answers"]
  )
})

test("an empty message never asks for notes", () => {
  assert.equal(wantsMemories("   "), false)
})

test("a greeting is classified as low complexity", () => {
  const intent = classifyIntent("hey")
  assert.equal(intent.complexity, "low")
  assert.equal(intent.recommendedEffort, "low")
})

test("a trivial turn is asked for light reasoning even when medium is chosen", () => {
  const intent = classifyIntent("hey")
  assert.equal(effortForTurn("medium", intent), "low")
})

test("an explicit high effort is never lowered", () => {
  const intent = classifyIntent("hey")
  assert.equal(effortForTurn("high", intent), "high")
})

test("a complex turn is left to the model's own judgement", () => {
  const intent = classifyIntent(
    "compare the trade-offs of Postgres and SQLite for a write-heavy service"
  )
  assert.notEqual(intent.complexity, "low")
  assert.equal(effortForTurn(null, intent), undefined)
})

test("a chosen effort is kept on a complex turn", () => {
  const intent = classifyIntent(
    "compare the trade-offs of Postgres and SQLite for a write-heavy service"
  )
  assert.equal(effortForTurn("medium", intent), "medium")
})

test("a stage timer renders each mark and the total", () => {
  const timer = createTimer()
  const done = timer.stage("route")
  done()
  const header = serverTimingHeader(timer)
  assert.match(header, /^route;dur=\d+\.\d, total;dur=\d+\.\d$/)
})

test("a timer with no marks still reports a total", () => {
  assert.match(serverTimingHeader(createTimer()), /^total;dur=\d+\.\d$/)
})

test("evergreen explanations and word tasks skip search while current requests keep it", () => {
  for (const prompt of ["What causes tides?", "What is HTTP 404?", "Give me a synonym for calm.", "Name three indoor hobbies."]) {
    assert.equal(classifyIntent(prompt).tools.webSearch, false, prompt)
  }
  for (const prompt of ["What causes tides? Cite sources.", "What are today's tides in Boston?", "What is the latest release of Python?"]) {
    assert.equal(classifyIntent(prompt).tools.webSearch, true, prompt)
  }
})

test("an evergreen question also gets the light reasoning that keeps its first token quick", () => {
  for (const prompt of ["What causes tides?", "What is HTTP 404?"]) {
    const intent = classifyIntent(prompt)
    assert.equal(intent.complexity, "low", prompt)
    assert.equal(effortForTurn("medium", intent), "low", prompt)
  }
  const failing = classifyIntent("I'm getting a 404 on my server")
  assert.ok(failing.intents.includes("troubleshooting"))
  assert.notEqual(failing.complexity, "low")
})
