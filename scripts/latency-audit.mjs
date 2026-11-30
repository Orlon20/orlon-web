/**
 * Latency audit: time every deterministic stage that runs before the first
 * token, so the cost of routing is visible and regressions are caught.
 *
 * Run: node --import ./tests/register-ts.mjs scripts/latency-audit.mjs
 */
import { register } from "node:module"
import { performance } from "node:perf_hooks"

register("../tests/ts-resolve-hook.mjs", import.meta.url)

const { analyzeConversation } = await import("../lib/orlon/context.ts")
const { classifyIntent } = await import("../lib/orlon/intent.ts")
const { buildSystemPrompt, buildOrlonInstructions, estimateTokens } = await import(
  "../lib/prompt/build.ts"
)
const { selectDirectMemories } = await import("../lib/orlon/memory-server.ts")
const { adaptiveDecision } = await import("../lib/orlon-ui/adaptive-router.ts")
const { imageIntent } = await import("../lib/create-image/intent.ts")

const CASES = {
  greeting: "hey",
  smalltalk: "thanks, that helped",
  rewrite: "make this shorter: Our platform helps teams ship software faster.",
  simple: "what is the capital of France?",
  followup: "why?",
  math: "what is 17% of 240?",
  coding: "fix this TypeScript error: Type 'string' is not assignable to type 'number'",
  research: "compare the latest iPhone and Pixel cameras",
}

const history = [
  { role: "user", content: "Write a launch email for our coffee subscription" },
  { role: "assistant", content: "Here is a launch email for a coffee subscription." },
]

const memories = {
  enabled: true,
  history_enabled: true,
  items: [
    { id: "1", text: "Prefers TypeScript and concise answers", project_id: null },
    { id: "2", text: "Uses metric units", project_id: null },
  ],
}

function time(fn, runs = 200) {
  fn() // warm
  const start = performance.now()
  for (let i = 0; i < runs; i++) fn()
  return (performance.now() - start) / runs
}

const rows = []
for (const [name, text] of Object.entries(CASES)) {
  const messages = [...history, { role: "user", content: text }]
  const ctxMs = time(() => analyzeConversation(history, text))
  const analysis = analyzeConversation(history, text)
  const intentMs = time(() =>
    classifyIntent(text, { context: analysis, enableSearch: false })
  )
  const intent = classifyIntent(text, { context: analysis, enableSearch: false })
  const imageMs = time(() => imageIntent(text, {}))
  const adaptiveMs = time(() => adaptiveDecision(text))
  const memMs = time(() =>
    selectDirectMemories(memories, text, null, { complexity: intent.complexity })
  )
  const workerMs = time(() =>
    buildOrlonInstructions({
      search: intent.tools.webSearch,
      adaptive: adaptiveDecision(text).offered || intent.tools.adaptiveUi,
      latest: text,
    })
  )
  const promptMs = time(() =>
    buildSystemPrompt({
      messages,
      memories: selectDirectMemories(memories, text, null, {
        complexity: intent.complexity,
      }),
      contextBrief: analysis.contextBrief,
      search: intent.tools.webSearch,
    })
  )
  const built = buildSystemPrompt({ messages, search: intent.tools.webSearch })
  rows.push({
    case: name,
    "total ms": +(ctxMs + intentMs + imageMs + adaptiveMs + memMs + workerMs + promptMs).toFixed(3),
    ctx: +ctxMs.toFixed(3),
    intent: +intentMs.toFixed(3),
    image: +imageMs.toFixed(3),
    adaptive: +adaptiveMs.toFixed(3),
    memory: +memMs.toFixed(3),
    worker: +workerMs.toFixed(3),
    prompt: +promptMs.toFixed(3),
    "prompt tokens": estimateTokens(built.standing) + estimateTokens(built.turn),
    effort: intent.recommendedEffort,
    web: intent.tools.webSearch,
  })
}

console.table(rows)

const worst = Math.max(...rows.map((r) => r["total ms"]))
console.log(`\nworst deterministic pre-token cost: ${worst.toFixed(3)} ms`)
console.log(`standing prompt: ${estimateTokens(buildSystemPrompt({ messages: [] }).standing)} tokens`)
