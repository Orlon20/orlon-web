import assert from "node:assert/strict"
import { test } from "node:test"

const { rehypeStreamWords, splitWords } = await import("../lib/markdown/rehype-stream-words.ts")

test("words become spans and spacing stays as text", () => {
  const parts = splitWords("Hello  big world")
  assert.deepEqual(
    parts.map((p) => (p.type === "text" ? `[${p.value}]` : p.children[0].value)),
    ["Hello", "[  ]", "big", "[ ]", "world"]
  )
})

test("code and math are never split", () => {
  const tree = {
    type: "root",
    children: [
      {
        type: "element",
        tagName: "p",
        children: [
          { type: "text", value: "Run " },
          { type: "element", tagName: "code", children: [{ type: "text", value: "npm run dev" }] },
          { type: "element", tagName: "span", properties: { className: ["katex"] }, children: [{ type: "text", value: "x + y" }] },
        ],
      },
    ],
  }
  rehypeStreamWords()(tree)
  const p = tree.children[0]
  assert.equal(p.children[0].tagName, "span")
  assert.equal(p.children[0].children[0].value, "Run")
  assert.equal(p.children[2].tagName, "code")
  assert.equal(p.children[2].children[0].value, "npm run dev")
  assert.equal(p.children[3].children[0].value, "x + y")
})
