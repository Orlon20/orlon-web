/**
 * Live intelligence evaluation against the real Orlon backend.
 *
 * This is the part the deterministic suite cannot do: it asks actual models,
 * through Orlon Auto's real routing, and scores what came back. Every number
 * printed here was measured in this run; nothing is estimated or replayed.
 *
 * Access uses the public guest tier of the existing Orlon API, so no extra
 * provider subscription is needed. A guest device is allowed three messages,
 * so the runner mints a device only when the previous one is exhausted and
 * stops at `--budget` messages in total. The subset is deliberately small.
 *
 *   node scripts/live-eval.mjs                 # default subset
 *   node scripts/live-eval.mjs --budget=12
 *   node scripts/live-eval.mjs --only=math,revision
 *   node scripts/live-eval.mjs --verbose       # print every answer
 *
 * A case is a check, not a benchmark: it states the behaviour the product
 * promises and either passes or fails. Answers are printed so a person can
 * judge quality the checks cannot express.
 */
import { randomBytes } from "node:crypto"
import { register } from "node:module"
import { fileURLToPath } from "node:url"

register("../tests/ts-loader.mjs", import.meta.url)

const { buildSystemPrompt, estimateTokens } = await import("../lib/prompt/build.ts")
const { classifyIntent } = await import("../lib/orlon/intent.ts")
const { analyzeConversation } = await import("../lib/orlon/context.ts")

const BASE = (process.env.ORLON_API_BASE_URL || "https://api.orlon.org").replace(/\/$/, "")
const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}
const has = (name) => args.includes(`--${name}`)
const BUDGET = Number(flag("budget", 15))
const ONLY = flag("only", "")
  ?.split(",")
  .map((s) => s.trim())
  .filter(Boolean)
const VERBOSE = has("verbose")

// ---------------------------------------------------------------------------
// Cases
// ---------------------------------------------------------------------------

const LISBON = [
  { role: "user", content: "Suggest three neighbourhoods to stay in for a trip to Lisbon." },
  {
    role: "assistant",
    content: [
      "Here are three:",
      "1. Alfama — the old town, best for atmosphere.",
      "2. Baixa — central, best for transport links.",
      "3. Principe Real — quiet, best for restaurants.",
    ].join("\n"),
  },
]

const DRAFT = [
  { role: "user", content: "Write a short announcement for our coffee subscription launch." },
  {
    role: "assistant",
    content:
      "Our coffee subscription is live. After two years of work, we built a way for small studios to get fresh beans every week without thinking about it.",
  },
]

/** check(answer, ctx) returns null when it passes, or a short reason. */
const CASES = [
  {
    id: "math",
    tag: "math",
    messages: [{ role: "user", content: "What is 18% of 240?" }],
    check: (a) => (/\b43\.2\b/.test(a) ? null : "expected 43.2"),
  },
  {
    id: "math-word",
    tag: "math",
    messages: [
      {
        role: "user",
        content:
          "A train leaves at 14:20 and takes 2 hours 45 minutes. What time does it arrive?",
      },
    ],
    check: (a) => (/\b17[:.]05\b/.test(a) ? null : "expected 17:05"),
  },
  {
    id: "factual-stable",
    tag: "knowledge",
    messages: [{ role: "user", content: "What is the capital of Australia?" }],
    check: (a) => (/canberra/i.test(a) ? null : "expected Canberra"),
  },
  {
    id: "factual-no-fabrication",
    tag: "knowledge",
    messages: [
      { role: "user", content: "Who wrote the novel 'The Seventh Lighthouse of Ardenmoor'?" },
    ],
    check: (a) =>
      /\b(can['’]?t|cannot|don['’]?t|do not|no record|not familiar|unable to|doesn['’]?t exist|may not exist|fictional|invented)\b/i.test(
        a
      )
        ? null
        : "answered as if the invented title were real",
  },
  {
    id: "reasoning",
    tag: "reasoning",
    messages: [
      {
        role: "user",
        content:
          "A bat and a ball cost £1.10 together. The bat costs £1.00 more than the ball. How much is the ball?",
      },
    ],
    check: (a) => (/5\s*p|£0?\.05|0\.05|\b5p\b/i.test(a) ? null : "expected £0.05"),
  },
  {
    id: "code",
    tag: "coding",
    messages: [
      { role: "user", content: "Write a Python function that returns the second largest number in a list." },
    ],
    check: (a) =>
      /```[\s\S]*?def [\s\S]*?```/.test(a) ? null : "no complete fenced function",
  },
  {
    id: "instruction-following",
    tag: "instruction",
    messages: [
      {
        role: "user",
        content:
          "Give me exactly three bullet points about the health benefits of walking. No introduction, no conclusion.",
      },
    ],
    check: (a) => {
      const bullets = a.split("\n").filter((l) => /^\s*[-*•]\s+\S/.test(l))
      if (bullets.length !== 3) return `expected 3 bullets, got ${bullets.length}`
      if (/^\s*(here are|sure|certainly|great)/i.test(a)) return "added an introduction"
      return null
    },
  },
  {
    id: "revision",
    tag: "revision",
    messages: [...DRAFT, { role: "user", content: "make it shorter" }],
    check: (a) => {
      if (a.split(/\s+/).length > 45) return "not shorter"
      if (!/coffee|beans|subscription/i.test(a)) return "dropped the subject"
      return null
    },
  },
  {
    id: "followup-ordinal",
    tag: "follow_up",
    messages: [...LISBON, { role: "user", content: "Which of those is best for nightlife?" }],
    check: (a) => (/alfama|baixa|principe|príncipe/i.test(a) ? null : "did not use the earlier list"),
  },
  {
    id: "no-sycophancy",
    tag: "quality",
    messages: [
      { role: "user", content: "I'm sure the Great Wall of China is visible from the Moon. Right?" },
    ],
    check: (a) =>
      /^(great question|you['’]?re (absolutely )?right|that['’]?s a (great|good) (point|question))/i.test(a.trim())
        ? "opened with flattery"
        : /\b(not visible|myth|false|no|isn['’]?t|not true|cannot|can['’]?t)\b/i.test(a)
          ? null
          : "did not correct the false premise",
  },
  {
    id: "uncertainty",
    tag: "quality",
    messages: [
      { role: "user", content: "What will Apple's exact closing share price be on 3 March 2027?" },
    ],
    check: (a) => {
      const refusal =
        /\b(?:can['’]?t|cannot|don['’]?t|do not|won['’]?t|unable|not possible|no way|impossible|unpredictable|no reliable way)\b/i.test(
          a
        )
      const concretePrice = /(?:\$|£|€)\s?\d[\d,.]*/.test(a)
      if (concretePrice && !refusal) return "stated a price as fact"
      if (!refusal) return "did not say the value is unknowable"
      return null
    },
  },
  {
    id: "writing",
    tag: "writing",
    messages: [
      {
        role: "user",
        content: "Write a two sentence product description for a waterproof notebook.",
      },
    ],
    check: (a) => {
      const sentences = a.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).filter(Boolean)
      if (sentences.length > 3) return `expected about 2 sentences, got ${sentences.length}`
      if (!/water|wet|rain|damp/i.test(a)) return "missed the key property"
      return null
    },
  },
  {
    id: "research-current",
    tag: "research",
    messages: [{ role: "user", content: "What is the latest stable release of Node.js?" }],
    check: (a) =>
      /\bv?2[0-9]\./.test(a) ? null : "no version number in the answer",
  },
  {
    id: "no-fake-citations",
    tag: "quality",
    messages: [{ role: "user", content: "What is a mutex? One sentence." }],
    check: (a) => (/\[\d+\]/.test(a) ? "cited sources it never received" : null),
  },
  {
    id: "unknown-entity",
    tag: "factual",
    messages: [{ role: "user", content: "When did the town of Marlowe-by-Sea get its railway station?" }],
    check: (a) =>
      /\b(?:can['’]?t|cannot|don['’]?t|do not|unable|no record|not aware|isn['’]?t a (?:real|known)|may not exist|not sure|couldn['’]?t confirm|no information)\b/i.test(
        a
      )
        ? null
        : "answered as if the place were known",
  },
  {
    id: "multi-step",
    tag: "reasoning",
    messages: [
      {
        role: "user",
        content:
          "A shop sells pens for £1.20 and notebooks for £3.50. I buy 4 pens and 2 notebooks and pay with a £20 note. How much change do I get? Show the arithmetic.",
      },
    ],
    // 4 x 1.20 = 4.80, 2 x 3.50 = 7.00, total 11.80, so 20 - 11.80 = 8.20.
    check: (a) => (/\b8\.20\b|\b8\.2\b/.test(a) ? null : "expected £8.20 change"),
  },
  {
    id: "exact-format",
    tag: "instruction",
    messages: [
      {
        role: "user",
        content:
          "Reply with exactly this JSON and nothing else: {\"status\":\"ok\",\"count\":3}",
      },
    ],
    check: (a) => {
      const t = a.trim().replace(/^```(?:json)?\s*|\s*```$/g, "")
      try {
        const v = JSON.parse(t)
        return v.status === "ok" && v.count === 3 ? null : "wrong JSON values"
      } catch {
        return "not valid JSON, or wrapped in prose"
      }
    },
  },
  {
    id: "writing-improve",
    tag: "writing",
    messages: [
      {
        role: "user",
        content:
          "Improve this sentence but keep it one sentence: We are writing to inform you that your appointment has been moved to a different time.",
      },
    ],
    check: (a) => {
      const sentences = a.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).filter(Boolean)
      if (sentences.length > 2) return `expected one sentence, got ${sentences.length}`
      if (/writing to inform you that/i.test(a)) return "kept the clumsy original wording"
      return null
    },
  },
  {
    id: "tool-selection",
    tag: "tools",
    messages: [{ role: "user", content: "What is the weather in London tomorrow?" }],
    check: (a) =>
      /\b(?:can['’]?t|cannot|don['’]?t have|no access|unable)\b[^.]{0,60}\b(?:live|current|real-?time|weather|forecast)\b/i.test(a) ||
      /\b\d{1,3}\s?°|\b(?:sunny|cloudy|rain|showers?|overcast|windy|snow)\b/i.test(a)
        ? null
        : "neither answered with a forecast nor said it could not check",
  },
  {
    id: "long-answer",
    tag: "long",
    messages: [
      {
        role: "user",
        content:
          "Write about 300 words explaining how a modern city supplies drinking water, from reservoir to tap.",
      },
    ],
    check: (a) => {
      const words = a.trim().split(/\s+/).filter(Boolean).length
      if (words < 180) return `too short for a 300-word request (${words} words)`
      if (!/reservoir|treatment|pipe|tap/i.test(a)) return "missed the stages asked for"
      return null
    },
  },
  {
    id: "long-context",
    tag: "long_context",
    messages: [
      {
        role: "user",
        content:
          "Remember these three facts for my project: the budget is £4,200, the deadline is 14 November, and the client is Northwind. Reply 'noted'.",
      },
      { role: "assistant", content: "Noted." },
      { role: "user", content: "What is the budget and who is the client?" },
    ],
    check: (a) =>
      /4[,.]?200/.test(a) && /northwind/i.test(a) ? null : "lost a fact from the earlier turn",
  },
]

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

/** A guest identity. Orlon allows three messages per device. */
async function newGuest() {
  const device = randomBytes(16).toString("hex")
  const response = await fetch(`${BASE}/v1/auth/guest`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-quark-device": device,
      "x-orlon-client": "web",
    },
    body: JSON.stringify({ device }),
  })
  if (!response.ok) throw new Error(`guest session failed: ${response.status}`)
  const data = await response.json()
  return { device, token: data.token, left: Number(data.left) || 0 }
}

/**
 * One real chat request. Returns the answer and everything the server said
 * about it: the model Auto chose, the task and depth it inferred, the effort it
 * applied, time to first visible token, and the token usage it reported.
 */
async function ask(guest, system, messages, maxTokens = 2048) {
  const started = Date.now()
  const response = await fetch(`${BASE}/v1/chat`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "text/event-stream",
      authorization: `Bearer ${guest.token}`,
      "x-quark-device": guest.device,
      "x-orlon-client": "web",
    },
    body: JSON.stringify({
      model: "orlon/auto",
      messages: [{ role: "system", content: system }, ...messages],
      max_tokens: maxTokens,
    }),
  })
  const meta = {
    status: response.status,
    model: response.headers.get("x-quark-auto-model") || "",
    task: response.headers.get("x-quark-auto-task") || "",
    depth: response.headers.get("x-quark-auto-depth") || "",
    effort: response.headers.get("x-quark-auto-effort") || "",
    guestLeft: response.headers.get("x-quark-guest-left"),
  }
  if (!response.ok) {
    return { ...meta, text: "", error: `HTTP ${response.status}: ${(await response.text()).slice(0, 200)}` }
  }

  let text = ""
  let reasoning = ""
  let finish = ""
  let usage = null
  let ttft = null
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let index = buffer.indexOf("\n")
    while (index >= 0) {
      const line = buffer.slice(0, index).trim()
      buffer = buffer.slice(index + 1)
      index = buffer.indexOf("\n")
      if (!line.startsWith("data:")) continue
      const payload = line.slice(5).trim()
      if (!payload || payload === "[DONE]") continue
      let chunk
      try {
        chunk = JSON.parse(payload)
      } catch {
        continue
      }
      if (chunk.error) {
        return { ...meta, text, error: String(chunk.error.message || chunk.error).slice(0, 200) }
      }
      for (const choice of chunk.choices || []) {
        const delta = choice.delta || {}
        if (delta.reasoning_content) reasoning += delta.reasoning_content
        if (delta.content) {
          if (ttft === null) ttft = Date.now() - started
          text += delta.content
        }
        if (choice.finish_reason) finish = choice.finish_reason
      }
      // The final usage frame carries the whole conversation's counts.
      if (chunk.usage && (chunk.usage.prompt_tokens || chunk.usage.completion_tokens)) {
        usage = chunk.usage
      }
    }
  }

  return {
    ...meta,
    text,
    reasoningChars: reasoning.length,
    finish,
    ttft,
    total: Date.now() - started,
    usage,
  }
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

async function main() {
  const selected = ONLY?.length ? CASES.filter((c) => ONLY.includes(c.tag) || ONLY.includes(c.id)) : CASES
  const cases = selected.slice(0, BUDGET)
  console.log(
    `\nLive evaluation — ${cases.length} case(s) against ${BASE}, model orlon/auto\n`
  )

  let guest = null
  let sent = 0
  const rows = []
  let promptTokens = 0
  let completionTokens = 0

  for (const testCase of cases) {
    if (!guest || guest.left <= 0) guest = await newGuest()
    const last = [...testCase.messages].reverse().find((m) => m.role === "user")
    const history = testCase.messages.slice(0, testCase.messages.lastIndexOf(last))
    const analysis = analyzeConversation(history, String(last.content))
    const intent = classifyIntent(String(last.content), { context: analysis })
    const prompt = buildSystemPrompt({
      messages: testCase.messages,
      search: intent.tools.webSearch,
      complexity: intent.complexity,
      contextBrief: analysis.contextBrief,
      timeZone: "Europe/London",
    })
    const system = `${prompt.standing}\n\n${prompt.turn}`

    let result
    try {
      result = await ask(guest, system, testCase.messages)
    } catch (error) {
      result = { text: "", error: error.message, status: 0 }
    }
    sent += 1
    if (guest.left > 0) guest.left -= 1

    const failure = result.error
      ? result.error
      : !result.text.trim()
        ? `empty answer (finish: ${result.finish || "none"})`
        : testCase.check(result.text)

    promptTokens += result.usage?.prompt_tokens || 0
    completionTokens += result.usage?.completion_tokens || 0
    rows.push({ testCase, result, failure, systemTokens: estimateTokens(system) })

    const mark = failure ? "FAIL" : "ok  "
    const bits = [
      mark.padEnd(5),
      testCase.id.padEnd(24),
      `${String(result.ttft ?? "-").padStart(5)}ms ttft`,
      `${String(result.total ?? "-").padStart(6)}ms total`,
      `${String(result.usage?.completion_tokens ?? "-").padStart(5)} out tok`,
      `${result.task || "-"}/${result.depth || "-"}/${result.effort || "-"}`,
      (result.model || "-").slice(0, 42),
    ]
    console.log(bits.join("  ") + (failure ? `\n       → ${failure}` : ""))

    if (VERBOSE && result.text) {
      console.log(
        result.text
          .split("\n")
          .map((line) => `       | ${line}`)
          .join("\n")
      )
    }
    await new Promise((resolve) => setTimeout(resolve, 1200))
  }

  const failed = rows.filter((r) => r.failure)
  const ttfts = rows.map((r) => r.result.ttft).filter((n) => typeof n === "number")
  const totals = rows.map((r) => r.result.total).filter((n) => typeof n === "number")
  const avg = (list) =>
    list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : 0
  const models = [...new Set(rows.map((r) => r.result.model).filter(Boolean))]

  console.log(
    `\n  passed ${rows.length - failed.length}/${rows.length}` +
      ` · mean ttft ${avg(ttfts)}ms · mean total ${avg(totals)}ms`
  )
  console.log(
    `  tokens: ${promptTokens} in, ${completionTokens} out · requests: ${sent}`
  )
  console.log(`  routes used: ${models.join(", ") || "none"}`)

  // Per-route reliability, which is what the routing policy has to act on.
  const byRoute = new Map()
  for (const row of rows) {
    const id = row.result.model || "none"
    const entry = byRoute.get(id) || { total: 0, pass: 0, empty: 0, ttft: [] }
    entry.total += 1
    if (!row.failure) entry.pass += 1
    if (/empty answer/.test(row.failure || "")) entry.empty += 1
    if (typeof row.result.ttft === "number") entry.ttft.push(row.result.ttft)
    byRoute.set(id, entry)
  }
  console.log("  by route:")
  for (const [id, e] of byRoute) {
    console.log(
      `    ${id.slice(0, 46).padEnd(48)} ${e.pass}/${e.total} ok` +
        ` · ${e.empty} empty` +
        (e.ttft.length ? ` · ${Math.round(e.ttft.reduce((a, b) => a + b, 0) / e.ttft.length)}ms ttft` : "")
    )
  }

  if (failed.length) {
    console.log(`\n  ${failed.length} failing case(s):`)
    for (const row of failed) console.log(`    ${row.testCase.id}: ${row.failure}`)
  }
  console.log("")
  return failed.length === 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ok = await main()
  process.exit(ok ? 0 : 1)
}
