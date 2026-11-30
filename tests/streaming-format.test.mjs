// Streaming markdown regression tests: replies are cut at every character, as
// a slow stream would deliver them, and each partial render is checked for
// raw syntax that would flash on screen. No server or model is involved.
import assert from "node:assert/strict"
import { test } from "node:test"
import { marked } from "marked"
import {
  normalizeLooseUiBlocks,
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
  assert.equal(
    prepareMarkdown("Pricing: $3/$15 per million, $3-$15, ($10), $5/mo, $100+.", [], false),
    "Pricing: \\$3/\\$15 per million, \\$3-\\$15, (\\$10), \\$5/mo, \\$100+."
  )
  assert.equal(prepareMarkdown("Fraction $1/2$ and sum $2+2$", [], false), "Fraction $1/2$ and sum $2+2$")
})

test("literal markdown inside code stays literal", () => {
  const partial = "```md\n# Title\n**bold**"
  assert.equal(stabilizeStreamingTail(partial), partial)
})

const nestedCode = 'print("$5 and $10, [1], **literal**, \\(x\\)")'
const writingSources = [{ url: "https://example.com/" }]

test("same-length fences keep the code and following prose in the Writing card", () => {
  for (const fence of ["```", "~~~"]) {
    const body = ["Example", "", `${fence}python`, nestedCode, fence, "", "Still in the card."].join("\n")
    const input = [`${fence}writing`, body, fence, "", "Outside the card."].join("\n")
    const output = prepareMarkdown(input, writingSources)
    const [card, after] = marked.lexer(output).filter((token) => token.type !== "space")
    assert.equal(card.lang, "writing")
    assert.equal(card.text, body)
    assert.equal(after.text, "Outside the card.")
  }
})

test("valid nested code stays literal during streaming and on completion", () => {
  const throughInnerClose = ["````md", "", "```python", nestedCode, "```", ""].join("\n")
  const finished = throughInnerClose + "\nKeep this in the card.\n````"
  assert.equal(prepareMarkdown(throughInnerClose, writingSources, true), throughInnerClose)
  assert.equal(prepareMarkdown(finished, writingSources), finished)
})

test("literal fence markers inside ordinary code are preserved", () => {
  const input = ["````python", 'example = """', "```writing", nestedCode, "```", '"""', "````"].join("\n")
  assert.equal(prepareMarkdown(input, writingSources), input)
})

test("emphasis closes early so it already renders as it will finish", () => {
  assert.equal(stabilizeStreamingTail("Here is **bo"), "Here is **bo**")
  assert.equal(stabilizeStreamingTail("Some *ita"), "Some *ita*")
  assert.equal(stabilizeStreamingTail("Here is **"), "Here is ")
  assert.equal(stabilizeStreamingTail("**bold*"), "**bold**")
})

const inlineSpec = JSON.stringify({
  v: 1,
  type: "flow",
  title: "How a page is built",
  steps: [
    { title: "Write code", detail: "HTML, CSS, JS" },
    { title: "Build", detail: "A local build runs" },
  ],
})
const inlineProse = "If you actually meant event website ideas, galleries come to mind."

test("a UI fence written mid-sentence still parses as a block", () => {
  const cases = [
    // A fence opened right after a sentence.
    `Here is the flow: \`\`\`orlon-ui\n${inlineSpec}\n\`\`\`\n${inlineProse}`,
    // A fence opened after a quoted mention of its language.
    `I'll show it as "orlon-ui" \`\`\`orlon-ui\n${inlineSpec}\n\`\`\`\n${inlineProse}`,
    // A payload sharing the opener's line.
    `Flow: \`\`\`orlon-ui ${inlineSpec}\n\`\`\`\n${inlineProse}`,
  ]
  for (const input of cases) {
    const tokens = marked.lexer(prepareMarkdown(input)).filter((t) => t.type !== "space")
    assert.deepEqual(tokens.map((t) => t.type), ["paragraph", "code", "paragraph"], input)
    assert.equal(tokens[1].lang, "orlon-ui")
    assert.equal(tokens[1].text, inlineSpec)
    // The prose after the block stays prose instead of being swallowed.
    assert.match(tokens[2].text, /galleries come to mind/)
  }
})

test("ordinary code fences and inline mentions are left alone", () => {
  const code = "Run:\n\n```js\nconst a = 1\n```\n\nDone."
  assert.equal(prepareMarkdown(code), code)
  const mention = "Write ` ```orlon-ui ` to start a block."
  assert.equal(prepareMarkdown(mention), mention)
  const fencedInside = "````md\n```orlon-ui\nnot a block\n```\n````"
  assert.equal(prepareMarkdown(fencedInside), fencedInside)
})

test("a UI spec written as loose key:value lines becomes a real block", () => {
  const input = [
    "Help me write a welcome message for new team members",
    "",
    "v:1",
    "type:draft",
    "title:Welcome Message for New Team Members",
    "body:Welcome to the team! We are thrilled to have you join us.",
  ].join("\n")
  const out = normalizeLooseUiBlocks(input)
  assert.match(out, /```orlon-ui/)
  assert.match(out, /"type":"draft"/)
  assert.match(out, /"v":1/)
  // The prose above it is untouched.
  assert.match(out, /^Help me write a welcome message/)
})

test("loose spec handling leaves real prose and code alone", () => {
  // Ordinary prose that happens to mention v:1 but names no UI type.
  const prose = "Here is the version: v:1 and nothing else."
  assert.equal(normalizeLooseUiBlocks(prose), prose)

  // A fenced code block is never rewritten.
  const fenced = ["```", "v:1", "type:draft", "body:not a spec", "```"].join("\n")
  assert.equal(normalizeLooseUiBlocks(fenced), fenced)
})

test("loose UI blocks validate structured fields and preserve adjacent prose", () => {
  const input = 'v : 1\ntype:choices\noptions:["Keep","Change"]\nContinue below.'
  assert.match(normalizeLooseUiBlocks(input), /"options":\["Keep","Change"\]/)
  assert.match(normalizeLooseUiBlocks(input), /```\n\nContinue below\.$/)

  const invalid = 'v:1\ntype:choices\noptions:["One option"]'
  assert.equal(normalizeLooseUiBlocks(invalid), invalid)

  const wrapped = ["````md", "```", "v:1", "type:draft", "body:Literal code", "````"].join("\n")
  assert.equal(normalizeLooseUiBlocks(wrapped), wrapped)
})
