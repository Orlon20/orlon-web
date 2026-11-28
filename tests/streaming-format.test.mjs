// Streaming markdown regression tests: replies are cut at every character, as
// a slow stream would deliver them, and each partial render is checked for
// raw syntax that would flash on screen. No server or model is involved.
import assert from "node:assert/strict"
import { test } from "node:test"
import {
  normalizeMath,
  prepareMarkdown,
  stabilizeStreamingTail,
} from "../lib/message-format.ts"

test("one-line and bracketed display math become display blocks", () => {
  assert.equal(normalizeMath("$$x^2$$"), "$$\nx^2\n$$")
  assert.match(normalizeMath("so \\[a+b\\] here"), /\$\$\na\+b\n\$\$/)
  assert.equal(normalizeMath("inline \\(x\\) ok"), "inline $x$ ok")
  assert.equal(normalizeMath("`$$code$$`"), "`$$code$$`")
})

const FIXTURES = {
  emphasis: "Here is **bold**, *italic*, ~~gone~~ and `code` in one line.",
  heading: "Intro line.\n\n## A heading\n\nBody text after it.",
  link: "See [the docs](https://example.com/guide) for more, and ![alt](https://example.com/a.png).",
  code: "Before.\n\n```typescript\nconst answer: number = 42\nconsole.log(\"**not bold**\")\n```\n\nAfter.",
  math: "The area is $A = \\pi r^2$ and\n\n$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$\n\nDone.",
  table: "| Plan | Price |\n| --- | --- |\n| Go | $2.99 |\n| Plus | $6.99 |\n\nAfter the table.",
  list: "Steps:\n\n- first item\n- **second** item\n1. numbered",
  setext: "A paragraph line\n- a list item, not a heading",
  multibyte: "Café **naïve** 日本語 *テスト* done.",
}

/** What a reader would see as raw syntax at the end of a partial render. */
function rawSyntaxIn(rendered) {
  const problems = []
  const inFence = ((rendered.match(/^ {0,3}`{3,}/gm) || []).length % 2) === 1
  const last = rendered.slice(rendered.lastIndexOf("\n") + 1)
  if (!inFence) {
    const plain = last.replace(/`[^`]*`/g, "")
    if ((last.match(/`/g) || []).length % 2) problems.push("open inline code")
    if ((plain.match(/\*\*/g) || []).length % 2) problems.push("dangling **")
    if (/^ {0,3}#{1,6}\s*$/.test(last)) problems.push("bare heading marker")
    if (/!?\[[^\]]*$/.test(last) || /\]\([^)]*$/.test(last)) problems.push("half link")
    if (/[*~`]$/.test(last) && !/(\*\*|~~|\*|`)$/.test(last.replace(/\s+$/, "")))
      problems.push("trailing marker")
    const para = rendered.slice(rendered.lastIndexOf("\n\n") + 2).split("\n")
    if (para.every((r) => r.trim().startsWith("|")) && !para.some((r) => /-{3,}/.test(r)))
      problems.push("table before divider")
  } else {
    const fenceLine = rendered.slice(rendered.lastIndexOf("```"))
    if (!fenceLine.includes("\n")) problems.push("fence line still arriving")
  }
  return problems
}

for (const [name, text] of Object.entries(FIXTURES)) {
  test(`${name}: no raw syntax at any token boundary`, () => {
    for (let i = 1; i <= text.length; i++) {
      const partial = text.slice(0, i)
      const rendered = prepareMarkdown(partial, [], true)
      const problems = rawSyntaxIn(rendered)
      assert.deepEqual(problems, [], `cut at ${i}: ${JSON.stringify(partial.slice(-30))} -> ${JSON.stringify(rendered.slice(-40))}`)
    }
  })

  test(`${name}: the finished reply is unchanged`, () => {
    assert.equal(prepareMarkdown(text, [], true).replace(/\s+$/, ""), prepareMarkdown(text, [], false).replace(/\s+$/, ""))
  })
}

test("math is held until its delimiter closes", () => {
  const rendered = prepareMarkdown("Area: $$\\int_0^1 x", [], true)
  assert.ok(!rendered.includes("$$"), rendered)
})

test("currency is never treated as math", () => {
  const rendered = prepareMarkdown("It costs $5 and $10 today.", [], true)
  assert.ok(rendered.includes("\\$5"), rendered)
})

test("literal markdown inside code stays literal", () => {
  const partial = "```md\n# Title\n**bold**"
  assert.equal(stabilizeStreamingTail(partial), partial)
})

test("emphasis closes early so it already renders as it will finish", () => {
  assert.equal(stabilizeStreamingTail("Here is **bo"), "Here is **bo**")
  assert.equal(stabilizeStreamingTail("Some *ita"), "Some *ita*")
  assert.equal(stabilizeStreamingTail("Here is **"), "Here is ")
  assert.equal(stabilizeStreamingTail("**bold*"), "**bold**")
})
