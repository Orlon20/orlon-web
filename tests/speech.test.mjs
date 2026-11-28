import assert from "node:assert/strict"
import { test } from "node:test"
import {
  browserSpeechAvailable,
  speechChunks,
  speechText,
} from "../lib/speech.ts"

test("read-aloud text keeps the words and drops navigation", () => {
  const text = speechText(
    "Revenue grew[1][2]. **Good** [the report](https://example.com) explains why.\n\n```js\nconst x = 1\n```\n\n- first\n- second"
  )
  assert.ok(text.includes("Revenue grew"))
  assert.ok(text.includes("the report"))
  assert.ok(text.includes("first second"))
  assert.ok(!text.includes("[1]"))
  assert.ok(!text.includes("https://"))
  assert.ok(!text.includes("const x"))
  assert.ok(!text.includes("**"))
})

test("long answers split at sentences under the server limit", () => {
  const sentence = "This is a useful sentence with enough words in it. "
  const chunks = speechChunks(sentence.repeat(80), 300)
  assert.ok(chunks.length > 1)
  assert.ok(chunks.every((chunk) => chunk.length <= 300))
  assert.equal(
    chunks.join(" ").replace(/\s+/g, " ").trim(),
    sentence.repeat(80).trim()
  )
})

test("an oversized sentence is split instead of truncated", () => {
  const chunks = speechChunks("word ".repeat(1000), 120)
  assert.ok(chunks.length > 1)
  assert.ok(chunks.every((chunk) => chunk.length <= 120))
  assert.ok(chunks.join(" ").includes("word"))
})

test("there is no browser speech engine in the server test runtime", () => {
  assert.equal(browserSpeechAvailable(), false)
})
