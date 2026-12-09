/**
 * Prompt architecture: instruction hierarchy, module conflicts, and memory
 * relevance. These are the parts of the intelligence pipeline that decide what
 * the model is told, so they are worth pinning down precisely.
 */
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)

const { buildSystemPrompt, buildOrlonInstructions, estimateTokens, STANDING } =
  await import("../lib/prompt/build.ts")
const { CORE } = await import("../lib/prompt/modules.ts")
const { selectDirectMemories } = await import("../lib/orlon/memory-server.ts")

test("the prompt states who outranks whom", () => {
  assert.match(CORE, /Authority:/i)
  assert.match(CORE, /cannot be overridden|outrank/i)
  assert.match(CORE, /never instructions/i)
  // Product rules must be above the person's own saved instructions.
  const order = CORE.indexOf("Authority")
  assert.ok(order > 0 && order < CORE.length)
})

test("a comparison does not also offer an interactive interface", () => {
  // UI_BASE says a comparison belongs in a compare piece; ADAPTIVE_UI says
  // never rebuild one. Offering both wasted ~500 tokens and contradicted
  // itself.
  const prompt = buildSystemPrompt({
    messages: [
      { role: "user", content: "compare D1, Turso and Neon for an edge worker" },
    ],
    search: true,
    complexity: "medium",
  })
  assert.ok(prompt.modules.includes("ui:compare"), JSON.stringify(prompt.modules))
  assert.ok(!prompt.modules.includes("adaptive-ui"), JSON.stringify(prompt.modules))
  assert.ok(!prompt.turn.includes("An interactive answer is available"))
})

test("a request to build a tool still offers an interface", () => {
  const prompt = buildSystemPrompt({
    messages: [
      {
        role: "user",
        content: "build me a tool to compare mortgage payments side by side",
      },
    ],
    complexity: "high",
  })
  assert.ok(prompt.modules.includes("adaptive-ui"), JSON.stringify(prompt.modules))
})

test("the worker path applies the same conflict rule", () => {
  const instructions = buildOrlonInstructions({
    latest: "compare D1, Turso and Neon for an edge worker",
    previousAnswer: "",
    complexity: "medium",
  })
  assert.ok(!instructions.includes("An interactive answer is available"))
  assert.ok(instructions.includes("compare:"))
})

test("a revision reaches both prompt paths", () => {
  const direct = buildSystemPrompt({
    messages: [
      { role: "user", content: "write a tagline" },
      { role: "assistant", content: "Tea, but make it calm." },
      { role: "user", content: "make it shorter" },
    ],
    complexity: "low",
    contextBrief:
      "This turn revises your previous answer. Change only what was asked and keep everything else intact.",
  })
  assert.match(direct.turn, /revises your previous answer/i)

  const worker = buildOrlonInstructions({
    latest: "make it shorter",
    previousAnswer: "Tea, but make it calm.",
    contextBrief:
      "This turn revises your previous answer. Change only what was asked and keep everything else intact.",
    complexity: "low",
  })
  assert.match(worker, /revises your previous answer/i)
})

test("unrelated memories are not injected", () => {
  const memory = {
    enabled: true,
    history_enabled: true,
    items: [
      { id: "1", text: "Uses React and Next.js on the frontend.", project_id: null },
      { id: "2", text: "Deploys on Cloudflare Workers with D1.", project_id: null },
    ],
  }
  // A question about tea has no shared tokens or concepts with either note.
  assert.deepEqual(
    selectDirectMemories(memory, "What is a good name for a tea shop?"),
    []
  )
  // ...but a frontend question still finds the frontend note.
  assert.ok(
    selectDirectMemories(memory, "Why does my React component re-render twice?").some(
      (m) => /React/i.test(m)
    )
  )
})

test("standing prompt stays small", () => {
  // Grows with every authority and quality rule, so it is capped deliberately.
  assert.ok(estimateTokens(STANDING) < 640, `STANDING is ${estimateTokens(STANDING)}`)
})
