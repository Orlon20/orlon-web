/**
 * Conversational behaviour: intent-first answers, corrections, usable writing,
 * unsupported accusations, short follow-ups, and length discipline.
 *
 * These pin the *behaviour the prompt asks for*, not exact prose, so the
 * wording can be tightened without breaking the suite.
 */
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)

const { CORE, FORMAT } = await import("../lib/prompt/modules.ts")
const { buildOrlonInstructions, estimateTokens, STANDING } = await import(
  "../lib/prompt/build.ts"
)
const { analyzeConversation } = await import("../lib/orlon/context.ts")

const assistant = (content) => ({ role: "assistant", content })
const user = (content) => ({ role: "user", content })

test("the assistant is told to work out the goal before answering", () => {
  assert.match(CORE, /trying to get done/i)
  assert.match(CORE, /latest message wins/i)
})

test("a correction replaces the earlier reading instead of being defended", () => {
  assert.match(CORE, /correction replaces your earlier reading/i)
  assert.match(CORE, /rather than defending it/i)

  const analysis = analyzeConversation([
    user("Write a launch email for our coffee subscription"),
    assistant("Here is a launch email for a coffee subscription."),
    user("Actually, use tea instead of coffee"),
  ])
  assert.match(analysis.contextBrief, /corrected the earlier reading/i)
  assert.match(analysis.contextBrief, /do not defend the old reading/i)
  assert.doesNotMatch(analysis.contextBrief, /prioritize over earlier turns/i)
})

test("writing requests get finished copy rather than a lecture", () => {
  assert.match(FORMAT, /give the finished, usable text first/i)
  assert.match(FORMAT, /no lecturing unless asked/i)
  assert.doesNotMatch(FORMAT, /strategy, ethics or best practice/i)
})

test("wrongdoing is described, never asserted, without evidence", () => {
  assert.match(CORE, /Never accuse/i)
  assert.match(CORE, /without direct evidence/i)
  assert.match(CORE, /describe what you can verify/i)
  assert.match(CORE, /facts, assumptions and opinions apart/i)
})

test("length follows the ask, with no moralising or closing summary", () => {
  assert.match(CORE, /one-line question gets a one-line answer/i)
  assert.match(CORE, /No moralising/i)
  // The rule lives in CORE only. Duplicating it in FORMAT cost tokens on every
  // turn without adding a constraint.
  assert.match(CORE, /closing summary/i)
  assert.doesNotMatch(FORMAT, /closing summary/i)
})

test("an ambiguous short follow-up is answered, not bounced back as a question", () => {
  const analysis = analyzeConversation([
    user("What is a good name for a tea shop?"),
    assistant("Leaf & Pour."),
    user("shorter"),
  ])
  // "shorter" is now recognised as a revision of the previous answer, which is
  // a more specific instruction than the generic short-follow-up line. Both
  // forbid stopping to ask.
  assert.equal(analysis.isRevision, true)
  assert.match(analysis.contextBrief, /revises your previous answer/i)
  assert.match(analysis.contextBrief, /do not restart the task, ask which part they mean/i)
  assert.doesNotMatch(analysis.contextBrief, /ask one brief clarifying question/i)
})

test("the web worker carries the same behaviour rules, compactly", () => {
  const worker = buildOrlonInstructions({ search: true })
  assert.match(worker, /Latest request first/i)
  assert.match(worker, /drop the old reading/i)
  assert.match(worker, /never accuse without evidence/i)
  assert.match(worker, /Writing gets copy first/i)
  assert.match(worker, /Match the ask/i)
})

test("the standing prompt stays small enough to be a latency win", () => {
  assert.ok(estimateTokens(STANDING) < 640, `STANDING is ${estimateTokens(STANDING)} tokens`)
  assert.ok(estimateTokens(buildOrlonInstructions({ search: false })) < 90)
  assert.ok(estimateTokens(buildOrlonInstructions({ search: true })) < 145)
})
