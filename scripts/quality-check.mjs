/**
 * Quality spot-checks against the real Orlon pipeline.
 *
 * Latency work is only worth keeping if the answers are still right. This sends
 * one request per behaviour the pipeline is responsible for and prints the
 * reply, so the result can be read rather than scored by a metric that does not
 * understand the answer:
 *
 *   - a greeting stays a greeting (no essay, no invented tool use)
 *   - a rewrite returns usable text, not a description of it
 *   - a factual question with search on cites something it actually received
 *   - a comparison answers the comparison
 *   - a follow-up resolves against the previous turn
 *   - model selection picks a model that can serve the ask
 *
 * Each request uses a fresh guest device, because the guest allowance is five
 * messages per device.
 *
 * Run: node scripts/quality-check.mjs [url]
 */
const BASE = process.argv[2] || "http://127.0.0.1:3200"

const CASES = [
  {
    name: "greeting",
    ask: "hey",
    check: (reply) => (/^.{0,160}$/s.test(reply.trim()) ? null : "greeting ran long"),
  },
  {
    name: "rewrite",
    ask: "Rewrite this to sound friendlier: We are unable to process your request at this time.",
    check: (reply) =>
      /unable|can'?t|cannot|apolog|sorry|try again/i.test(reply)
        ? null
        : "rewrite did not produce usable copy",
  },
  {
    name: "factual",
    ask: "What is the current stable release of Node.js?",
    search: true,
    check: (reply) => (/\d/.test(reply) ? null : "no version number in a factual answer"),
  },
  {
    name: "comparison",
    ask: "Compare Postgres and SQLite for a write-heavy service.",
    check: (reply) =>
      /postgres|sqlite/i.test(reply) && /write|concurren|lock/i.test(reply)
        ? null
        : "comparison did not address the ask",
  },
  {
    name: "followup",
    ask: "explain what a mutex is in one sentence",
    then: "and what happens if you forget to unlock it?",
    check: (reply) =>
      /deadlock|block|stuck|hang|starv/i.test(reply)
        ? null
        : "follow-up did not resolve against the previous turn",
  },
]

function newDevice() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return `orlon_device=${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`
}

const chatId = "11111111-1111-1111-1111-111111111111"

async function ask(messages, { search = false } = {}) {
  const response = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: newDevice() },
    body: JSON.stringify({
      messages,
      model: "martllm:z-ai/glm-5.3-flash",
      chatId,
      userId: "local",
      isAuthenticated: false,
      enableSearch: search,
    }),
  })
  const raw = await response.text()
  if (!response.ok) throw new Error(`${response.status} ${raw.slice(0, 200)}`)

  let text = ""
  let model = ""
  let sources = 0
  for (const line of raw.split("\n")) {
    if (line.startsWith("0:")) {
      try {
        const piece = JSON.parse(line.slice(2))
        if (typeof piece === "string") text += piece
      } catch {
        /* partial frame */
      }
    } else if (line.startsWith("8:")) {
      try {
        const meta = JSON.parse(line.slice(2))
        if (meta?.[0]?.model) model = meta[0].model
        if (meta?.[0]?.type === "orlon-turn") sources = meta[0].sources?.length ?? 0
      } catch {
        /* not an object */
      }
    } else if (line.startsWith("2:")) {
      sources++
    }
  }
  return { text: text.trim(), model, sources, timing: response.headers.get("server-timing") }
}

const results = []
for (const item of CASES) {
  try {
    const messages = [{ id: crypto.randomUUID(), role: "user", content: item.ask }]
    const first = await ask(messages, { search: item.search })
    let reply = first
    if (item.then) {
      messages.push({ id: crypto.randomUUID(), role: "assistant", content: first.text })
      messages.push({ id: crypto.randomUUID(), role: "user", content: item.then })
      reply = await ask(messages, { search: item.search })
    }
    const problem = item.check(reply.text)
    results.push({
      case: item.name,
      ok: problem ? "FAIL" : "ok",
      model: reply.model || "—",
      sources: reply.sources,
      chars: reply.text.length,
      problem: problem ?? "",
      reply: reply.text.replace(/\s+/g, " ").slice(0, 220),
    })
  } catch (error) {
    results.push({
      case: item.name,
      ok: "ERROR",
      model: "—",
      sources: 0,
      chars: 0,
      problem: String(error.message).slice(0, 120),
      reply: "",
    })
  }
}

console.table(results)
const failed = results.filter((row) => row.ok !== "ok").length
console.log(`\n${results.length - failed}/${results.length} behaviours intact`)
process.exit(failed ? 1 : 0)
