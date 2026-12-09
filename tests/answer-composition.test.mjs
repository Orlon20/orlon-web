/**
 * Answer composition: the rules that decide whether a reply reads like a
 * polished answer or a wall of research text.
 *
 * The risk these tests exist to contain is the opposite failure: adding
 * "use headings and lists" until every answer, including "what is 2+2", comes
 * back with three headings. So each rule is checked for presence *and* the
 * instruction not to apply it to simple answers is checked too.
 */
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)

const { FORMAT, RESEARCH, CORE } = await import("../lib/prompt/modules.ts")
const { buildSystemPrompt, estimateTokens, STANDING } = await import(
  "../lib/prompt/build.ts"
)

test("the answer leads with its conclusion", () => {
  assert.match(FORMAT, /lead with the conclusion/i)
})

test("structure follows the content and is never forced", () => {
  // Both halves matter: headings where they help, and none where they do not.
  assert.match(FORMAT, /shape follow the content/i)
  assert.match(FORMAT, /short answer stays one or two paragraphs/i)
  assert.match(FORMAT, /headings only where/i)
  assert.match(FORMAT, /never put structure on a simple answer/i)
})

test("a trivial answer carries no composition instruction at all", () => {
  // The rules live in the standing block, but a one-line turn must not be
  // invited to expand: no research module, no UI module, no context brief.
  const prompt = buildSystemPrompt({
    messages: [{ role: "user", content: "what is 2+2?" }],
    complexity: "low",
  })
  assert.deepEqual(prompt.modules, [])
  assert.equal(prompt.turn, "")
})

test("citation placement is specified, with a space and before the full stop", () => {
  assert.match(RESEARCH, /space before \[1\]/i)
  assert.match(RESEARCH, /before the full stop/i)
})

test("authoritative sources outrank community posts", () => {
  assert.match(RESEARCH, /primary and official sources/i)
  assert.match(RESEARCH, /over forums, aggregators and social posts/i)
})

test("numerical findings are broken out, but only when they carry the answer", () => {
  assert.match(RESEARCH, /more than two figures of the same kind/i)
  assert.match(RESEARCH, /list them one per line/i)
  // Conditional, not blanket: a single number stays in the sentence.
  assert.match(RESEARCH, /of the same kind/i)
})

test("accuracy and qualification survive the formatting rules", () => {
  assert.match(CORE, /state uncertainty/i)
  assert.match(RESEARCH, /if the evidence is thin, say so/i)
  assert.match(RESEARCH, /absence from results is not proof/i)
})

test("the standing block stays within its budget", () => {
  // Composition guidance is +20 tokens; the rest lives in RESEARCH, which is
  // only sent on turns that actually have sources.
  assert.ok(estimateTokens(STANDING) < 660, `STANDING is ${estimateTokens(STANDING)}`)
  const searching = buildSystemPrompt({
    messages: [{ role: "user", content: "what is the latest Node.js release?" }],
    search: true,
  })
  assert.ok(searching.modules.includes("research"))
})

test("citation spacing is normalised whatever the model writes", async () => {
  const { linkCitations } = await import("../lib/message-format.ts")
  const sources = [{ url: "https://a.example/x" }, { url: "https://b.example/y" }]
  // Glued to a word: a space is inserted before the chip.
  assert.match(linkCitations("Revenue grew[1] fast.", sources), /grew \[1\]\(/)
  // Pushed after the full stop: the marker moves in front of it.
  assert.match(linkCitations("Revenue grew.[1]", sources), /grew \[1\]\([^)]*\)\./)
  // A group keeps its members adjacent, with one space in front of the group.
  assert.match(
    linkCitations("Both[1][2] rose.", sources),
    /Both \[1\]\([^)]*\)\[2\]\([^)]*\) rose\./
  )
  // A markdown reference is not a citation and is left exactly as written.
  assert.equal(
    linkCitations("[text](https://x.example) and [a][1]", sources),
    "[text](https://x.example) and [a][1]"
  )
  // Inside code, nothing is touched.
  assert.match(linkCitations("`x[1]` stays", sources), /`x\[1\]` stays/)
})
