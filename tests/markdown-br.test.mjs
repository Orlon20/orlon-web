// A model's <br> inside a table cell is a line break, not literal text.
import assert from "node:assert/strict"
import { test } from "node:test"
import { unified } from "unified"
import remarkParse from "remark-parse"
import remarkGfm from "remark-gfm"

const { remarkBr } = await import("../lib/markdown/remark-br.ts")
const tree = async (md) => {
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkBr)
  return processor.run(processor.parse(md))
}
const types = (node, out = []) => {
  out.push(node.type === "html" ? `html:${node.value}` : node.type)
  for (const child of node.children ?? []) types(child, out)
  return out
}

test("<br> in a table cell becomes a line break", async () => {
  const seen = types(await tree("| A | B |\n|---|---|\n| one<br>two | x <br/> y |"))
  assert.equal(seen.filter((t) => t === "break").length, 2)
  assert.ok(!seen.some((t) => /^html:<br/i.test(t)))
})

test("other HTML is left alone (and so never rendered)", async () => {
  const seen = types(await tree("Text with <b>bold</b>."))
  assert.ok(seen.includes("html:<b>"))
  assert.ok(!seen.includes("break"))
})
