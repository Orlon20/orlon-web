// System prompt assembly: the standing part is shared and stable, the turn
// part carries only what the turn needs, and every Intelligent UI example in
// the prompt is accepted by the real validator.
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)
const { buildOrlonInstructions, buildSystemPrompt, estimateTokens, STANDING } = await import(
  "../lib/prompt/build.ts"
)
const { UI_SPECS } = await import("../lib/prompt/modules.ts")
const { validateSpec } = await import("../lib/orlon-ui/schema.ts")

const NOW = new Date("2026-11-25T12:00:00Z")
const user = (content, extra = {}) => ({ role: "user", content, ...extra })
const build = (messages, options = {}) =>
  buildSystemPrompt({ messages, now: NOW, timeZone: "UTC", ...options })

test("standing prompt is identical across turns and people", () => {
  const a = build([user("hi")], { instructions: "Be brief." })
  const b = build([user("plot my sales")], { search: true })
  assert.equal(a.standing, b.standing)
  assert.equal(a.standing, STANDING)
  assert.ok(!a.standing.includes("2026"), "no date in the cacheable part")
})

test("small talk carries no specialised modules", () => {
  const p = build([user("thanks, that helped")])
  assert.deepEqual(p.modules, [])
  assert.ok(!build([user("what is 2+2")]).modules.includes("ui:followups"))
  assert.ok(build([user("Help me plan a three day trip to Lisbon in spring please")]).modules.includes("ui:followups"))
  assert.ok(estimateTokens(p.turn) < 30)
})

test("relevant modules are added, and only those", () => {
  assert.deepEqual(build([user("Plot our monthly growth as a chart")]).modules, ["ui:chart"])
  assert.ok(build([user("How much would a $300k mortgage cost per month?")]).modules.includes("ui:calculator"))
  assert.ok(build([user("Write an email to my landlord about the heating")]).modules.includes("ui:draft"))
  // A request to draw is answered by the image service before any model runs,
  // so the model is only told about pictures when the turn is about one
  // without asking for one: a format to write, a prompt, or advice.
  assert.ok(!build([user("Draw a picture of a fox in the snow")]).modules.includes("images"))
  assert.ok(build([user("Give me an SVG logo for a bakery")]).modules.includes("images"))
  assert.ok(build([user("Write a prompt for an image generator")]).modules.includes("images"))
  assert.ok(build([user("read this", { experimental_attachments: [{}] })]).modules.includes("attachments"))
})

test("maths and code get no checklist or flow pieces", () => {
  const m = build([user("Solve x^2 - 5x + 6 = 0 and show the steps briefly.")]).modules
  assert.ok(!m.includes("ui:steps"))
  const c = build([user("Write a function that shows the steps of bubble sort")]).modules
  assert.ok(!c.includes("ui:steps") && !c.includes("ui:flow"))
  assert.ok(build([user("Give me a 5-step plan to learn guitar")]).modules.includes("ui:steps"))
})

test("search instructions only when search is actually on", () => {
  assert.ok(build([user("latest iPhone price")], { search: true }).modules.includes("research"))
  const off = build([user("latest iPhone price")])
  assert.ok(off.modules.includes("no-search"))
  assert.ok(!off.turn.includes("Web search is on"))
})

test("a follow-up keeps the UI type the last answer used", () => {
  const messages = [
    user("show revenue"),
    { role: "assistant", content: 'Here:\n```orlon-ui\n{"v":1,"type":"chart","labels":["a","b"],"series":[{"values":[1,2]}]}\n```' },
    user("make it bars instead"),
  ]
  assert.ok(build(messages).modules.includes("ui:chart"))
})

test("explicit output formats suppress optional extras on both chat paths", () => {
  const previousAnswer = '```orlon-ui\n{"v":1,"type":"chart"}\n```'
  const messages = [user("Chart my sales"), { role: "assistant", content: previousAnswer }]
  for (const latest of [
    "Compare these laptop prices and return only valid JSON.",
    "Show me the best places to visit in Lisbon. Plain text only.",
    "Update that interactive sales chart. Output CSV only.",
    "Write a script to chart these values. Code only, no Markdown.",
    "Compare these plans. No Markdown.",
    "Build me a mini-app to size a loan. Raw JSON.",
    "Compare these models and respond in JSON.",
    "Compare these options. Return valid CSV.",
    `${"a long project description\n".repeat(200)}Use that to plan the launch. Raw JSON only.`,
  ]) {
    const direct = build([...messages, user(latest)])
    const worker = buildOrlonInstructions({ latest, previousAnswer, adaptive: true })
    assert.ok(direct.modules.includes("output-format"), latest.slice(-80))
    assert.ok(!direct.modules.some((module) => module.startsWith("ui:") || module === "adaptive-ui"))
    for (const prompt of [direct.turn, worker]) {
      assert.match(prompt, /Return only the requested format/)
      assert.doesNotMatch(prompt, /Structured pieces:|Photos:|Interactive widget available/)
    }
  }
})

test("format constraints preserve research, attachments, and saved instructions", () => {
  const latest = "Compare the latest prices with this file. Respond with JSON only."
  const instructions = "Use metric units."
  const direct = build([user(latest, { experimental_attachments: [{}] })], { search: true, instructions })
  const worker = buildOrlonInstructions({ latest, search: true, instructions })
  assert.deepEqual(direct.modules, ["instructions", "research", "attachments", "output-format"])
  assert.match(direct.turn, /Use metric units/)
  assert.match(worker, /Prefer primary sources/)
  assert.match(worker, /Use metric units/)
  assert.match(worker, /Return only the requested format/)
})

test("discussing a format or asking for a comparison keeps the normal reply options", () => {
  for (const latest of [
    "Compare JSON and YAML for configuration.",
    "Compare when JSON only supports strings with when it supports arrays.",
    "Explain what 'JSON only' means and compare it to CSV.",
    "Compare JSON output with a chart.",
    "Compare the wording of two labels: Code only runs on Linux.",
  ]) {
    const direct = build([user(latest)])
    const worker = buildOrlonInstructions({ latest })
    assert.ok(direct.modules.includes("ui:compare"), latest)
    assert.ok(!direct.modules.includes("output-format"), latest)
    assert.match(worker, /Structured pieces:/)
  }
})

test("custom instructions go in the turn part, never the standing part", () => {
  const p = build([user("hi")], { instructions: "Answer in French." })
  assert.ok(p.turn.includes("Answer in French."))
  assert.ok(!p.standing.includes("French"))
})

test("every UI example in the prompt passes the real validator", () => {
  for (const [kind, line] of Object.entries(UI_SPECS)) {
    // The first balanced {...} on the line is the example.
    const start = line.indexOf("{")
    let depth = 0
    let end = start
    for (; end < line.length; end++) {
      if (line[end] === "{") depth++
      if (line[end] === "}" && --depth === 0) break
    }
    const json = line.slice(start, end + 1)
    const spec = JSON.parse(json)
    // Examples show shape; fill the minimums the validator asks for.
    let n = 0
    const filled = JSON.parse(
      JSON.stringify(spec).replace(/""/g, () => `"x${n++}"`)
    )
    if (kind === "compare") filled.options[1] = { name: "B" }
    if (kind === "steps" || kind === "stats" || kind === "accordion")
      filled.items.push(filled.items[0])
    if (kind === "timeline") filled.events.push(filled.events[0])
    if (kind === "palette") filled.colors.push({ hex: "#ffffff" })
    assert.ok(validateSpec(filled), `${kind} example should validate`)
  }
})

test("bad time zones fall back to UTC", () => {
  assert.ok(build([user("hi")], { timeZone: "Mars/Olympus" }).turn.includes("(UTC)"))
})

test("a chat in a project carries the project and its instructions in the turn part", () => {
  const p = build([user("draft the intro")], {
    project: { name: "Thesis", instructions: "Use British spelling." },
  })
  assert.ok(p.modules.includes("project"))
  assert.ok(p.turn.includes('project "Thesis"'))
  assert.ok(p.turn.includes("Use British spelling."))
  assert.equal(p.standing, STANDING, "the cacheable part never changes")
  // A project with no instructions still names itself; no project, nothing.
  const bare = build([user("hi")], { project: { name: "Thesis", instructions: "" } })
  assert.ok(bare.turn.includes('project "Thesis".'))
  assert.ok(!build([user("hi")]).modules.includes("project"))
  assert.ok(!build([user("hi")], { project: { name: "  ", instructions: "x" } }).modules.includes("project"))
})

test("web worker instructions are compact and keep formatting, sources and custom context", () => {
  const project = { name: "Thesis", instructions: "Write in British English." }
  const brief = buildOrlonInstructions({ search: false })
  const research = buildOrlonInstructions({ search: true })
  assert.ok(estimateTokens(brief) < 90)
  assert.ok(estimateTokens(research) < 150)
  assert.match(brief, /language-tagged code/)
  assert.match(research, /cite supporting sources beside claims/)
  assert.match(research, /narrower query/)
  assert.match(buildOrlonInstructions({ search: true, instructions: "Use examples.", project }), /Use examples\.[\s\S]*Write in British English\./)
  assert.ok(build([user("Continue the draft")], { project: { ...project, instructions: "x".repeat(7000) + "last instruction" } }).turn.includes("last instruction"))
})
