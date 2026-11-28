import assert from "node:assert/strict"
import { test } from "node:test"
import { needsWebSearch } from "../lib/orlon/search-intent.ts"

test("static chat does not wait for a web search", () => {
  for (const text of [
    "hello",
    "Explain why the sky is blue in two sentences.",
    "Write an email to my manager about the launch.",
    "How do I center a div with CSS?",
    "Solve 3x + 5 = 20.",
    "Translate this sentence into French.",
    "test",
    "Say hello in one short sentence.",
    "Tell me a joke.",
    "Give me a short compliment.",
  ]) {
    assert.equal(needsWebSearch(text), false, text)
  }
})

test("changing facts and explicit lookups still search", () => {
  for (const text of [
    "What is the latest version of Next.js?",
    "Who won the match last night?",
    "Compare the iPhone 17 and Pixel 10 prices.",
    "Find internships for design students.",
    "Search the web for the official docs.",
    "What is the weather tomorrow?",
    "What is DeepRelay?",
    "Is Northstar Robotics a real company?",
    "Tell me about the new DeepSeek release.",
  ]) {
    assert.equal(needsWebSearch(text), true, text)
  }
})

test("the explicit controls win over the heuristic", () => {
  assert.equal(needsWebSearch("hello", { enabled: true }), true)
  assert.equal(needsWebSearch("hello", { depth: "quick" }), true)
  assert.equal(needsWebSearch("https://example.com/page"), true)
})
