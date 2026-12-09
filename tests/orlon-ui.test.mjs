// Intelligent UI validation: specs are data, checked field by field.
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)
const { compileFormula } = await import("../lib/orlon-ui/formula.ts")
const { parseSpec, validateSpec } = await import("../lib/orlon-ui/schema.ts")

test("a valid chart passes and keeps its numbers", () => {
  const spec = validateSpec({
    v: 1,
    type: "chart",
    kind: "line",
    labels: ["Jan", "Feb"],
    series: [{ name: "Users", values: [10, 20] }],
  })
  assert.equal(spec?.type, "chart")
  assert.deepEqual(spec.series[0].values, [10, 20])
  assert.equal(spec.provenance, "example")
})

test("mismatched or non-numeric chart data is rejected", () => {
  assert.equal(
    validateSpec({
      type: "chart",
      labels: ["a", "b"],
      series: [{ values: [1] }],
    }),
    null
  )
  assert.equal(
    validateSpec({
      type: "chart",
      labels: ["a", "b"],
      series: [{ values: [1, "2"] }],
    }),
    null
  )
  assert.equal(
    validateSpec({
      type: "chart",
      kind: "pie",
      labels: ["a", "b"],
      series: [{ values: [1, -2] }],
    }),
    null
  )
})

test("unknown types and versions fall back", () => {
  assert.equal(validateSpec({ type: "script", code: "alert(1)" }), null)
  assert.equal(
    validateSpec({
      v: 2,
      type: "steps",
      items: [{ title: "a" }, { title: "b" }],
    }),
    null
  )
  assert.equal(parseSpec('{"type":"steps","items":[{"title":"a"'), null)
})

test("formulas only reach inputs and whitelisted maths", () => {
  const f = compileFormula("round(price * qty * (1 + tax/100), 2)", [
    "price",
    "qty",
    "tax",
  ])
  assert.equal(f({ price: 10, qty: 3, tax: 20 }), 36)
  assert.equal(compileFormula("constructor", ["a"]), null)
  assert.equal(compileFormula("a.constructor('x')", ["a"]), null)
  assert.equal(compileFormula("alert(1)", ["a"]), null)
  assert.equal(compileFormula("a; b", ["a", "b"]), null)
  assert.equal(compileFormula("2 ^ 3 ^ 2", [])({}), 512)
})

test("calculator with an unsafe formula is rejected as a whole", () => {
  const bad = validateSpec({
    type: "calculator",
    inputs: [{ id: "a", label: "A", value: 1 }],
    outputs: [{ label: "X", formula: "window.location" }],
  })
  assert.equal(bad, null)
})

test("links in picks must be http(s)", () => {
  const spec = validateSpec({
    type: "picks",
    items: [
      { name: "A", url: "javascript:alert(1)" },
      { name: "B", url: "https://example.com" },
    ],
  })
  assert.equal(spec.items[0].url, null)
  assert.equal(spec.items[1].url, "https://example.com/")
})

test("palette only keeps real hex colours", () => {
  const spec = validateSpec({
    type: "palette",
    colors: [{ hex: "#112233" }, { hex: "red" }, { hex: "#abcdef" }],
  })
  assert.equal(spec.colors.length, 2)
})

test("choices: duplicates dropped, multi flag kept strictly boolean", () => {
  const single = validateSpec({ type: "choices", options: ["A", "A", "B"] })
  assert.deepEqual(single.options, ["A", "B"])
  assert.equal(single.multi, false)
  assert.equal(
    validateSpec({ type: "choices", multi: "yes", options: ["A", "B"] }).multi,
    false
  )
  assert.equal(
    validateSpec({ type: "choices", multi: true, options: ["A", "B"] }).multi,
    true
  )
  assert.equal(validateSpec({ type: "choices", options: ["A"] }), null)
})

test("followups: at most three short, plain-text options", () => {
  const spec = validateSpec({
    type: "followups",
    options: ["a", "b", "c", "d", { x: 1 }],
  })
  assert.deepEqual(spec.options, ["a", "b", "c"])
  assert.equal(validateSpec({ type: "followups", options: [] }), null)
})

test("a spec fenced as plain json still renders natively, ordinary JSON does not", async () => {
  const { isUiBlock } = await import("../lib/orlon-ui/schema.ts")
  const spec =
    '{"v":1,"type":"chart","kind":"bar","title":"Alphabet quarterly revenue"'
  assert.equal(isUiBlock("json", spec), true, "partial text while streaming")
  assert.equal(isUiBlock(undefined, spec), true)
  assert.equal(
    isUiBlock("json", '{ "type": "flow", "v": 1, "steps": [] }'),
    true
  )
  assert.equal(isUiBlock("orlon-ui", "anything"), true)
  // An everyday JSON example the person asked for stays a code block.
  assert.equal(isUiBlock("json", '{"name":"chart","type":"bar"}'), false)
  assert.equal(isUiBlock("json", '{"type":"chart","data":[1,2]}'), false)
  assert.equal(isUiBlock("json", '{"v":1,"type":"widget"}'), false)
  assert.equal(isUiBlock("ts", spec), false)
})

test("citation house styles all become [n]", async () => {
  const { normalizeCitations } = await import("../lib/message-format.ts")
  assert.equal(
    normalizeCitations("Revenue was $102.3B【source 1】."),
    "Revenue was $102.3B[1]."
  )
  assert.equal(
    normalizeCitations("See 【2†L3-L5】 and [Source 3]."),
    "See [2] and [3]."
  )
  assert.equal(normalizeCitations("Code `【1】` stays"), "Code `【1】` stays")
})

test("a citation straight after a word is linked too", async () => {
  const { linkCitations } = await import("../lib/message-format.ts")
  const out = linkCitations("Revenue grew[1] and fell [2].", [
    { url: "https://a.example/x" },
    { url: "https://b.example/y" },
  ])
  // Spacing is normalised before the link is added, so a marker glued to a
  // word still renders with a space in front of the chip.
  assert.ok(out.includes("grew [1](https://a.example/x)"))
  assert.ok(out.includes(" [2](https://b.example/y)"))
  // Adjacent citations are both links and stay adjacent, with one space in
  // front of the group.
  assert.ok(
    linkCitations("Both[1][2]", [
      { url: "https://a.example/x" },
      { url: "https://b.example/y" },
    ]).includes("Both [1](https://a.example/x)[2](https://b.example/y)")
  )
  // Markdown links and references are left alone.
  assert.equal(
    linkCitations("[text](https://x.example) and [a][1]", [
      { url: "https://a.example" },
    ]),
    "[text](https://x.example) and [a][1]"
  )
})

test("gallery validates http(s) image URLs and drops unsafe ones", () => {
  const spec = validateSpec({
    type: "gallery",
    title: "Previews",
    items: [
      { url: "https://example.com/a.png", caption: "Valid", source: "https://example.com" },
      { url: "javascript:alert(1)", caption: "Bad" },
      { url: "ftp://example.com/b.png", caption: "Unsupported" },
    ],
  })
  assert.equal(spec.type, "gallery")
  assert.equal(spec.items.length, 1)
  assert.equal(spec.items[0].url, "https://example.com/a.png")
  assert.equal(spec.items[0].source, "https://example.com/")
  assert.equal(
    validateSpec({ type: "gallery", items: [{ url: "javascript:alert(1)" }] }),
    null
  )
})

test("callout validates tone and requires non-empty body", () => {
  const tip = validateSpec({
    type: "callout",
    tone: "tip",
    title: "Note",
    body: "Check rate limits first.",
  })
  assert.equal(tip.tone, "tip")
  assert.equal(tip.body, "Check rate limits first.")
  const fallback = validateSpec({
    type: "callout",
    tone: "unknown",
    body: "Falls back to info.",
  })
  assert.equal(fallback.tone, "info")
  assert.equal(validateSpec({ type: "callout", tone: "warning", body: "  " }), null)
})

test("accordion requires at least two complete items", () => {
  const ok = validateSpec({
    type: "accordion",
    items: [
      { title: "Q1", detail: "A1" },
      { title: "Q2", detail: "A2" },
    ],
  })
  assert.equal(ok.items.length, 2)
  assert.equal(
    validateSpec({ type: "accordion", items: [{ title: "Only one", detail: "A" }] }),
    null
  )
  assert.equal(
    validateSpec({
      type: "accordion",
      items: [
        { title: "Q1", detail: "" },
        { title: "Q2", detail: "A2" },
      ],
    }),
    null
  )
})

test("intelligent-ui and smart-ui fence aliases are recognised", async () => {
  const { isUiBlock } = await import("../lib/orlon-ui/schema.ts")
  assert.equal(isUiBlock("intelligent-ui", "{}"), true)
  assert.equal(isUiBlock("smart-ui", "{}"), true)
  assert.equal(isUiBlock("orlon_ui", "{}"), true)
})

test("a loose one-line spec the model fenced as json still renders", async () => {
  const { isUiBlock } = await import("../lib/orlon-ui/schema.ts")
  const loose =
    'v: 1, type: followups, options: ["Convert this to Tailwind", "Show the config"]'
  assert.equal(isUiBlock("json", loose), true, "never shown as raw code")
  assert.equal(isUiBlock(undefined, `{ ${loose} }`), true)
  assert.deepEqual(parseSpec(loose), {
    type: "followups",
    options: ["Convert this to Tailwind", "Show the config"],
  })
  // Commas and colons inside the strings stay as written.
  assert.deepEqual(parseSpec('v: 1, type: followups, options: ["a: b, c", "d"]'), {
    type: "followups",
    options: ["a: b, c", "d"],
  })
  // An ordinary loose example without the marker is still code.
  assert.equal(isUiBlock("json", "name: chart, type: bar"), false)
  assert.equal(isUiBlock("yaml", loose), false)
})
