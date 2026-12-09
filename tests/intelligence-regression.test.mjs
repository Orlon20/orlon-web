/**
 * Gate: the intelligence regression suite must pass, and the prompt must stay
 * within its token budget.
 *
 * The suite lives in `scripts/intelligence-eval.mjs` so it can also be run on
 * its own and read by a person. This test is what makes it a regression gate
 * rather than a report nobody looks at.
 */
import assert from "node:assert/strict"
import { test } from "node:test"

const { runSuite } = await import("../scripts/intelligence-eval.mjs")

test("every intelligence regression case passes", () => {
  const { results } = runSuite()
  const failures = results
    .filter((result) => result.failures.length > 0)
    .map((result) => `${result.id}: ${result.failures.join("; ")}`)
  assert.deepEqual(failures, [])
})

test("the suite covers the categories the product depends on", () => {
  const { byCategory } = runSuite()
  for (const category of [
    "conversation",
    "follow_up",
    "writing",
    "knowledge",
    "reasoning",
    "math",
    "coding",
    "research",
    "image",
    "memory",
    "adaptive_ui",
    "ambiguity",
    "long_conversation",
    "error_recovery",
    "safety",
  ]) {
    assert.ok(byCategory.has(category), `missing category ${category}`)
  }
})

test("prompt cost stays within the everyday budget", () => {
  const { results, standingTokens } = runSuite()
  // The standing block is sent on every single turn, so it is the one number
  // that must not creep.
  assert.ok(standingTokens <= 660, `standing prompt is ${standingTokens} tokens`)
  const turns = results.map((r) => r.notes.turnTokens).filter((n) => typeof n === "number")
  const average = turns.reduce((a, b) => a + b, 0) / turns.length
  assert.ok(average <= 260, `average turn prompt is ${Math.round(average)} tokens`)
})
