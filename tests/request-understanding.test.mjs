/**
 * Request understanding: how an ordinary message is read.
 *
 * These are the behaviours a person notices immediately: does Orlon know a
 * short message continues the last one, does "make it shorter" edit rather
 * than restart, and does a question inside a conversation still get searched
 * when it is about something new.
 */
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)

const { analyzeConversation } = await import("../lib/orlon/context.ts")
const { classifyIntent } = await import("../lib/orlon/intent.ts")
const { buildSystemPrompt } = await import("../lib/prompt/build.ts")
const { needsWebSearch } = await import("../lib/orlon/search-intent.ts")

const history = [
  { role: "user", content: "I'm planning a trip to Lisbon next month." },
  {
    role: "assistant",
    content:
      "Three neighbourhoods worth staying in: Alfama for atmosphere, Baixa for transport, Principe Real for restaurants.",
  },
]

test("lowercase typing is not treated as a request for terse answers", () => {
  // Capitalisation is not a style signal. It used to add "casual and direct,
  // low-ceremony" to almost every turn, which quietly shortened real answers.
  for (const text of [
    "explain how database indexes work",
    "what is 2+2?",
    "compare postgres and sqlite",
    "summarise the key risks in this contract",
  ]) {
    const analysis = analyzeConversation([], text)
    assert.doesNotMatch(analysis.contextBrief, /casual|low-ceremony/i, text)
  }
})

test("a revision turn says to change only what was asked", () => {
  for (const text of [
    "make it shorter",
    "make it better",
    "do it again",
    "combine those",
    "no, the other one",
    "continue",
    "try again",
    "improve this: our product is good",
  ]) {
    const analysis = analyzeConversation(history, text)
    assert.equal(analysis.isRevision, true, text)
    assert.match(analysis.contextBrief, /keep(?:ing)? (?:everything else|the rest)/i, text)
  }
})

test("an ordinary new question is not a revision", () => {
  for (const text of [
    "What's the capital of Australia?",
    "who is the ceo of figma",
    "write a python function to reverse a string",
  ]) {
    assert.equal(analyzeConversation(history, text).isRevision, false, text)
  }
})

test("a follow-up is only recognised from an actual backward reference", () => {
  // Continuity (for context) and anaphora (for search suppression and referent
  // resolution) are different questions and must not share one heuristic.
  for (const text of ["what about the second one", "and dinner?", "make it shorter", "why?"]) {
    assert.equal(analyzeConversation(history, text).isAnaphoric, true, text)
  }
  for (const text of [
    "who is the ceo of figma",
    "what is the price of bitcoin",
    "What's the capital of Australia?",
  ]) {
    assert.equal(analyzeConversation(history, text).isAnaphoric, false, text)
  }
})

test("a short new question inside a conversation can still search", () => {
  const analysis = analyzeConversation(history, "who is the ceo of figma")
  const intent = classifyIntent("who is the ceo of figma", { context: analysis })
  assert.equal(intent.tools.webSearch, true)

  // ...while a genuine backward reference stays local.
  const followUp = analyzeConversation(history, "what about the second one")
  const local = classifyIntent("what about the second one", { context: followUp })
  assert.equal(local.tools.webSearch, false)
})

test("building a tool is not a reason to search the web", () => {
  for (const text of [
    "build me a tool to compare mortgage payments",
    "make a calculator for splitting a bill",
    "create a widget that compares loan rates",
  ]) {
    assert.equal(needsWebSearch(text), false, text)
    assert.equal(classifyIntent(text).tools.webSearch, false, text)
  }
})

test("pure arithmetic is a light turn, not a reasoning turn", () => {
  const intent = classifyIntent("what is 18% of 240?")
  assert.equal(intent.complexity, "low")
  assert.equal(intent.recommendedEffort, "low")
})

test("ordinary conversation and writing stay lean", () => {
  const prompt = buildSystemPrompt({
    messages: [{ role: "user", content: "make it better" }],
    complexity: "low",
  })
  assert.deepEqual(prompt.modules.filter((m) => m.startsWith("ui:")), [])
})

test("a request to choose is answered, not bounced back as a choices widget", () => {
  const prompt = buildSystemPrompt({
    messages: [{ role: "user", content: "help me choose a laptop for video editing" }],
    complexity: "medium",
  })
  assert.ok(!prompt.modules.includes("ui:choices"), JSON.stringify(prompt.modules))
})

test("a writing request about technical subject matter still gets the draft piece", () => {
  const prompt = buildSystemPrompt({
    messages: [{ role: "user", content: "write a LinkedIn post about our new API endpoint" }],
    complexity: "medium",
  })
  assert.ok(prompt.modules.includes("ui:draft"), JSON.stringify(prompt.modules))
})
