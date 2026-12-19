/**
 * Does the new composition rule actually change answers?
 *
 * It sends the same question to the same route twice, once with the previous
 * writing/research rules and once with the new ones, and measures the shapes
 * the rules are supposed to produce: a lead answer, broken-out figures,
 * citation spacing, and paragraph density.
 *
 * This is a rule-text A/B, not a full product test: it calls the API directly
 * so the rules can be compared without deploying the worker. Routes are the
 * guest-reachable ones, which are small, so the numbers are noisy and are
 * reported as raw counts rather than as a quality score.
 *
 *   node scripts/composition-ab.mjs [runs]
 */
import { randomBytes } from "node:crypto"

const BASE = (process.env.ORLON_API_BASE_URL || "https://api.orlon.org").replace(/\/$/, "")
const RUNS = Number(process.argv[2] || 2)

const OLD_RULES = `Never use em dashes. Lead with the direct answer. Prefer natural paragraphs, meaningful headings and selective bold emphasis; use lists, headings, bold text, tables, or emojis only when they genuinely help. Use a table only when it genuinely improves a comparison. Keep short answers short, match the response length to the complexity. No restated question or closing summary.
Cite relevant sources as [n] for supported claims. Compare options against the user's actual budget and criteria; favor authoritative documentation and concrete numbers over marketing.`

const NEW_RULES = `Never use em dashes. Lead with the direct answer, then the detail that supports it. Let the shape follow the content: a short answer stays one or two paragraphs, and a longer one gets headings only where it truly has separate parts. Prefer natural paragraphs, meaningful headings and selective bold emphasis; use lists, headings, bold text, tables, or emojis only when they genuinely help, and never put structure on a simple answer. When several figures or findings carry the answer, give each its own short line saying what it measures instead of packing them into a paragraph. Use a table only when it genuinely improves a comparison. Keep short answers short, match the response length to the complexity. No restated question or closing summary.
Cite relevant sources as [n] for supported claims, with a space before the marker and the marker placed after the clause it supports and before the full stop, never inside a word. If the answer gives more than two figures of the same kind (prices, limits, specs, dates), list them one per line, each with what it measures, rather than running them together in a sentence. Prefer primary and official sources over summaries, and those over forums, aggregators and social posts.`

const CASES = [
  {
    id: "numbers",
    prompt:
      "Compare the pricing of the three most popular cloud storage plans. Include the exact monthly and annual prices and storage limits for each, with sources.",
  },
  {
    id: "simple",
    prompt: "What is the capital of Australia?",
  },
]

async function guest() {
  const device = randomBytes(16).toString("hex")
  const r = await fetch(`${BASE}/v1/auth/guest`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-quark-device": device, "x-orlon-client": "web" },
    body: JSON.stringify({ device }),
  })
  if (!r.ok) throw new Error(`guest ${r.status}`)
  const d = await r.json()
  return { device, token: d.token, left: Number(d.left) || 0 }
}

async function ask(g, system, prompt) {
  const started = Date.now()
  const r = await fetch(`${BASE}/v1/chat`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "text/event-stream",
      authorization: `Bearer ${g.token}`,
      "x-quark-device": g.device,
      "x-orlon-client": "web",
    },
    body: JSON.stringify({
      model: "deepseek/deepseek-v4.1-flash",
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
      max_tokens: 900,
    }),
  })
  const route = "deepseek/deepseek-v4.1-flash"
  if (!r.ok) return { text: "", route, error: `HTTP ${r.status}` }
  let text = ""
  let ttft = null
  const reader = r.body.getReader()
  const dec = new TextDecoder()
  let buf = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let i
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      if (!line.startsWith("data:")) continue
      const p = line.slice(5).trim()
      if (!p || p === "[DONE]") continue
      let c
      try {
        c = JSON.parse(p)
      } catch {
        continue
      }
      for (const ch of c.choices || []) {
        if (ch.delta?.content) {
          if (ttft === null) ttft = Date.now() - started
          text += ch.delta.content
        }
      }
    }
  }
  return { text, route, ttft, total: Date.now() - started }
}

/** The shapes the rules are meant to produce. */
function shape(text) {
  const lines = text.split("\n")
  const headings = lines.filter((l) => /^\s{0,3}#{1,6}\s+\S/.test(l)).length
  const bullets = lines.filter((l) => /^\s*[-*•]\s+\S/.test(l)).length
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p && !/^[-*•#>|\d]/.test(p))
  const longest = paragraphs.reduce((n, p) => Math.max(n, p.split(/\s+/).length), 0)
  const glued = (text.match(/[A-Za-z0-9]\[\d{1,2}\]/g) || []).length
  const spaced = (text.match(/\s\[\d{1,2}\]/g) || []).length
  const afterStop = (text.match(/[.!?]\s*\[\d{1,2}\]/g) || []).length
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return { words, headings, bullets, longestParagraph: longest, glued, spaced, afterStop }
}

const pad = (s, n) => String(s).padEnd(n)
const num = (s, n) => String(s).padStart(n)

async function main() {
  console.log(`\nComposition A/B — ${CASES.length} case(s) x ${RUNS} run(s), rules compared directly\n`)
  let g = null
  const totals = { old: {}, new: {} }

  for (const c of CASES) {
    console.log(`  ${c.id}: ${c.prompt.slice(0, 62)}…`)
    for (let run = 0; run < RUNS; run++) {
      for (const [label, rules] of [["old", OLD_RULES], ["new", NEW_RULES]]) {
        if (!g || g.left <= 0) g = await guest()
        g.left -= 1
        const r = await ask(g, rules, c.prompt)
        if (r.error) {
          console.log(`    ${pad(label, 4)} #${run + 1}  ${r.error}`)
          continue
        }
        const s = shape(r.text)
        for (const [k, v] of Object.entries(s)) totals[label][k] = (totals[label][k] || 0) + v
        console.log(
          `    ${pad(label, 4)} #${run + 1}  ` +
            `${num(s.words, 4)}w  headings ${num(s.headings, 2)}  bullets ${num(s.bullets, 2)}  ` +
            `longest para ${num(s.longestParagraph, 3)}w  ` +
            `cites glued ${num(s.glued, 2)} spaced ${num(s.spaced, 2)} after-stop ${num(s.afterStop, 2)}  ` +
            `${num(r.ttft ?? "-", 5)}ms ttft  ${r.route.slice(0, 34)}`
        )
        await new Promise((r) => setTimeout(r, 1200))
      }
    }
  }

  console.log("\n  totals over all runs")
  for (const label of ["old", "new"]) {
    const t = totals[label]
    console.log(
      `    ${pad(label, 4)} words ${num(t.words || 0, 5)}  headings ${num(t.headings || 0, 3)}  ` +
        `bullets ${num(t.bullets || 0, 3)}  glued citations ${num(t.glued || 0, 3)}  ` +
        `spaced citations ${num(t.spaced || 0, 3)}  after full stop ${num(t.afterStop || 0, 3)}`
    )
  }
  console.log(
    "\n  Raw counts on small guest-reachable routes. A higher bullet and spaced-citation count is the intended\n" +
      "  direction; it is not a quality score, and the sample is too small to claim one.\n"
  )
}

await main()
