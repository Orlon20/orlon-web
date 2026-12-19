/**
 * End-to-end first-token benchmark against a running Orlon server.
 *
 * The in-process audit (scripts/latency-audit.mjs) proves the routing work is
 * free; this measures what a person actually waits for, from request to first
 * byte and to the last token, and reports median and p95 so a single slow
 * sample cannot hide behind an average.
 *
 * Run: node scripts/ttft-benchmark.mjs [url] [runs]
 */
const BASE = process.argv[2] || "http://127.0.0.1:3100"
const RUNS = Number(process.argv[3] || 5)

const CASES = {
  greeting: "hey",
  math: "what is 2+2?",
  simple: "what is the capital of France?",
  explain: "explain what a mutex is in two sentences",
}

const chatId = "11111111-1111-1111-1111-111111111111"

async function once(text) {
  const started = performance.now()
  const response = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: [{ role: "user", content: text }],
      model: "martllm:z-ai/glm-5.3-flash",
      chatId,
      userId: "local",
      isAuthenticated: false,
      enableSearch: false,
    }),
  })
  if (!response.ok || !response.body) {
    throw new Error(`${response.status} ${response.statusText}`)
  }

  const reader = response.body.getReader()
  let first = 0
  let bytes = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (!first && value?.length) first = performance.now() - started
    bytes += value?.length ?? 0
  }
  const total = performance.now() - started
  return {
    ttfb: first || total,
    total,
    timing: response.headers.get("server-timing") || "",
    bytes,
  }
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
  return {
    median: at(0.5),
    p95: at(0.95),
    min: sorted[0],
    max: sorted[sorted.length - 1],
  }
}

const rows = []
for (const [name, text] of Object.entries(CASES)) {
  const samples = []
  for (let i = 0; i < RUNS; i++) {
    try {
      samples.push(await once(text))
    } catch (error) {
      samples.push({ ttfb: NaN, total: NaN, timing: String(error), bytes: 0 })
    }
  }
  const ok = samples.filter((s) => Number.isFinite(s.ttfb))
  if (!ok.length) {
    rows.push({ case: name, ttfb: "failed", total: "failed", "server-timing": samples[0].timing })
    continue
  }
  const ttfb = stats(ok.map((s) => s.ttfb))
  const total = stats(ok.map((s) => s.total))
  rows.push({
    case: name,
    n: ok.length,
    "ttfb median ms": Math.round(ttfb.median),
    "ttfb p95 ms": Math.round(ttfb.p95),
    "total median ms": Math.round(total.median),
    "total p95 ms": Math.round(total.p95),
    "server-timing": ok[ok.length - 1].timing,
  })
}

console.table(rows)
