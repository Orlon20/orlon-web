// A searched answer that says it couldn't find what was asked is redone once
// at Research depth; a good answer, or one that never searched, is left alone.
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)
const { isThin } = await import("../lib/orlon/thin-answer.ts")

test("answers that came back without the information are thin", () => {
  for (const text of [
    "Your sources list the 2025 earnings releases but don't include the revenue figures, so I can't build an accurate chart yet.",
    "I couldn't find the official launch date in the results.",
    "I wasn't able to confirm the current price.",
    "There is no reliable data on this yet.",
    "Live data unavailable for this ticker.",
    "For exact numbers, check Alphabet's investor relations page.",
    "I don’t have the quarterly revenue figures for Alphabet (Google) for 2025, so I can’t create a complete earnings chart.",
    "The only verified number in the available sources is the Q3-2025 revenue.",
  ]) {
    assert.equal(isThin(text, true), true, text)
  }
})

test("good answers, and answers that never searched, are not redone", () => {
  assert.equal(isThin("Alphabet reported $102.3 billion in revenue for Q3 2025 [1].", true), false)
  assert.equal(isThin("Here are three solid picks under $1,000 [1][2].", true), false)
  assert.equal(isThin("I can't find anything wrong with this code.", false), false)
  // Text inside code is never read as the answer's own words.
  assert.equal(isThin("```\n// couldn't find file\n```\nThe fix is above.", true), false)
})
