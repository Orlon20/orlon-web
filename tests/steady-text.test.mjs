import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { nextLength, wordEnd } from "../lib/chat/steady-text.ts"
import { rehypeStreamWords, splitWords } from "../lib/markdown/rehype-stream-words.ts"

const TEXT = "Light scatters in the air. ".repeat(60)

/** Runs the reveal at 60 frames a second and returns what each frame showed. */
function play({ bursts, complete = Infinity }) {
  const frames = []
  let shown = 0
  let last = 0
  for (let t = 0; t < 20_000; t += 16) {
    const size = bursts.filter(([at]) => at <= t).reduce((n, [, chars]) => n + chars, 0)
    const text = TEXT.slice(0, size)
    const next = nextLength(text, shown, t - last, t >= complete)
    if (next > shown) {
      shown = next
      last = t
    }
    frames.push([t, shown, size])
    if (t >= complete && shown === size) break
  }
  return frames
}

test("only whole words are shown, in order", () => {
  assert.equal(wordEnd("one two", 0), 3)
  assert.equal(wordEnd("one two", 3), 7)
  for (const [, shown, size] of play({ bursts: [[0, 200]], complete: 900 }))
    assert.ok(shown === 0 || shown === size || TEXT[shown] === " ", `cut inside a word at ${shown}`)
})

test("a burst is written out over several frames, not dropped in at once", () => {
  const steps = play({ bursts: [[0, 300]] })
    .map(([, shown], i, all) => shown - (all[i - 1]?.[1] ?? 0))
    .filter(Boolean)
  assert.ok(steps.length > 10, `${steps.length} steps`)
  assert.ok(Math.max(...steps) < 60, `largest jump ${Math.max(...steps)}`)
})

test("the screen is never far behind a fast model", () => {
  const bursts = Array.from({ length: 40 }, (_, i) => [i * 100, 30])
  for (const [t, shown, size] of play({ bursts }))
    if (t > 600 && t < 4000) assert.ok(size - shown < 160, `${size - shown} waiting at ${t}ms`)
})

test("a finished reply is complete within half a second", () => {
  const frames = play({ bursts: [[0, 900]], complete: 160 })
  const [t, shown, size] = frames.at(-1)
  assert.equal(shown, size)
  assert.ok(t - 160 < 500, `${t - 160}ms`)
})

test("no word can appear before the one to its left", () => {
  for (const part of splitWords("a b c"))
    assert.equal(part.properties?.style, undefined)
})

test("a message you send reserves no empty row for its buttons", () => {
  const source = readFileSync("app/components/chat/message-user.tsx", "utf8")
  assert.match(source, /data-sent-message/)
  assert.match(source, /grid-rows-\[0fr\]/)
})

test("a word that is still arriving waits for its end", () => {
  assert.equal(nextLength("every d", 5, 1000, false), 5)
  assert.equal(nextLength("every day ", 5, 1000, false), 10)
  assert.equal(nextLength("every d", 5, 1000, true), 7, "unless the reply is complete")
  const url = `see https://example.org/${"a".repeat(40)}`
  assert.equal(nextLength(url, 3, 1000, false), url.length, "long links don't stall")
})

test("languages without spaces keep flowing", () => {
  const text = "\u5929\u7a7a\u662f\u84dd\u8272\u7684"
  assert.equal(nextLength(text, 0, 1000, false), text.length)
  assert.equal(wordEnd(text, 0), 1)
})

test("long paragraphs animate only their newest words, and lose none", () => {
  const words = Array.from({ length: 500 }, (_, i) => `w${i}`)
  const paragraph = (children) => ({ type: "root", children: [{ type: "element", tagName: "p", children }] })
  const tree = paragraph([
    { type: "text", value: words.slice(0, 300).join(" ") + " " },
    { type: "element", tagName: "strong", children: [{ type: "text", value: words.slice(300).join(" ") }] },
  ])
  rehypeStreamWords()(tree)
  let spans = 0
  const textOf = (node) => {
    if (node.properties?.className?.includes("orlon-word")) spans++
    return node.value ?? (node.children ?? []).map(textOf).join("")
  }
  assert.equal(textOf(tree), words.join(" "))
  assert.ok(spans >= 64 && spans < 128, `${spans} spans`)
})
