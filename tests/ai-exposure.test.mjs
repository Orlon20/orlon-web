// The AI exposure estimate comes from a model, so its reply is untrusted:
// only a well-formed object is accepted, fields are clamped, and the level is
// derived from the score, never taken from the model.
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)
const { parseExposure } = await import("../lib/orlon/ai-exposure.ts")

test("a normal reply is accepted and its level derived from the score", () => {
  const r = parseExposure(
    'Sure: {"score": 72, "summary": "Much of the drafting is automatable.", "atRisk": ["First drafts"], "durable": ["Client calls"], "level": "low"}'
  )
  assert.equal(r.score, 72)
  assert.equal(r.level, "high") // the model's "low" is ignored
  assert.deepEqual(r.atRisk, ["First drafts"])
})

test("scores are clamped and lists capped", () => {
  const r = parseExposure(
    JSON.stringify({ score: 140, summary: "x", atRisk: ["a", "b", "c", "d", "e"], durable: [1, "ok"] })
  )
  assert.equal(r.score, 100)
  assert.equal(r.atRisk.length, 4)
  assert.deepEqual(r.durable, ["ok"])
  assert.equal(parseExposure(JSON.stringify({ score: -5, summary: "x" })).level, "low")
})

test("malformed or incomplete replies are rejected, never filled in", () => {
  assert.equal(parseExposure("no json here"), null)
  assert.equal(parseExposure('{"score": "high", "summary": "x"}'), null)
  assert.equal(parseExposure('{"score": 40}'), null)
  assert.equal(parseExposure('{"score": 40, "summary": '), null)
})

test("long summaries end at a sentence boundary", () => {
  const first = "Most of this role is drafting reports that AI tools can already write well."
  const long = `${first} ${"word ".repeat(80)}`
  const r = parseExposure(JSON.stringify({ score: 50, summary: long }))
  assert.equal(r.summary, first)
  // No usable sentence end: trimmed at a word with an ellipsis.
  const r2 = parseExposure(JSON.stringify({ score: 50, summary: "word ".repeat(100) }))
  assert.ok(r2.summary.endsWith("…") && !r2.summary.endsWith(" …"))
})
