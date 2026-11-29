// Whether a turn may use the web. The failure this guards against is a search
// on work that has nothing to look up: editing the person's own draft, or
// drawing a picture. Both used to search, which added latency and citations to
// text that was already in the message.
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)
const { needsWebSearch } = await import("../lib/orlon/search-intent.ts")

test("editing the person's own text never searches", () => {
  for (const text of [
    "Improve this text: Our team delivers solutions that help clients achieve their goals.",
    "Make this paragraph clearer and more concise",
    "Rewrite this email to sound friendlier",
    "Polish this sentence for me",
    "Tighten this copy",
    "Make the previous text more professional",
    "Fix the grammar in this paragraph",
    "Can you improve my resume summary?",
    "Rewrite this to be shorter",
    "Edit this so it reads better",
    "Make it less formal",
    "Proofread this paragraph for spelling",
    "Clean up my cover letter",
    "Summarise this article I pasted below",
  ]) {
    assert.equal(needsWebSearch(text), false, text)
  }
})

test("making a picture never searches", () => {
  for (const text of [
    "Generate a logo for my bakery",
    "Make me a wallpaper",
    "Make the previous image more realistic",
    "Create an icon for a coffee shop",
    "Draw a fox in watercolour",
  ]) {
    assert.equal(needsWebSearch(text), false, text)
  }
})

test("a real information need still searches", () => {
  for (const text of [
    "What's the latest React version?",
    "Who is the current CEO of Anthropic?",
    "Search the web for the best laptops 2026",
    "What are current mortgage rates?",
    "Compare the iPhone 16 and Pixel 9 prices today",
    "Is there news about the Orion launch?",
    "Improve my text and also find the latest stats on remote work",
    "What is the weather in Lisbon this week?",
  ]) {
    assert.equal(needsWebSearch(text), true, text)
  }
})

test("an explicit instruction to search still wins over an editing verb", () => {
  // The search classes are checked before the editing ones, so a person who
  // asks for both gets both.
  assert.equal(
    needsWebSearch("Search the web, then improve my paragraph about it"),
    true
  )
})

test("an explicit instruction not to search is still honoured", () => {
  assert.equal(
    needsWebSearch("Explain this without searching the web, using only the text above"),
    false
  )
})
