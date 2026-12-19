/**
 * End-to-end chat benchmark against a running Orlon server.
 *
 * The in-process audit (scripts/latency-audit.mjs) proves the deterministic
 * routing work is free. This measures what a person actually waits for:
 *
 *   - TTFT is the first *visible* token, not the first byte. The response
 *     begins with activity annotations (`8:[…]`) that render as a spinner, so
 *     timing first-byte would flatter every answer by the length of its
 *     preamble.
 *   - Cold and warm are reported separately. The first request to a fresh
 *     process pays for the model catalog, the provider client and the TLS
 *     handshake; the rest do not, and mixing them hides both.
 *   - Errors are counted, not thrown away. A benchmark that silently drops the
 *     failures reports the latency of the requests that worked.
 *   - Streaming speed (visible characters per second after the first token)
 *     separates "started fast" from "finished fast".
 *
 * Run: node scripts/chat-benchmark.mjs [url] [warmRuns] [coldRuns] [cases]
 *
 * `cases` is a comma-separated subset (default: all). The long-generation
 * categories take tens of seconds each, so a full 100-sample run over every
 * category is a 45-minute job; run those separately with fewer samples rather
 * than cutting the sample count on the categories that finish quickly.
 */
const BASE = process.argv[2] || "http://127.0.0.1:3100"
const WARM_RUNS = Number(process.argv[3] || 100)
const COLD_RUNS = Number(process.argv[4] || 3)
const ONLY = process.argv[5]
  ? process.argv[5].split(",").map((name) => name.trim()).filter(Boolean)
  : null
// Pause between requests, in milliseconds. The upstream refuses bursts from one
// identity, so a benchmark that fires back-to-back measures the rate limiter
// instead of the product. Pacing keeps every sample a real answer.
const GAP_MS = Number(process.env.BENCH_GAP_MS || 0)
// How long to wait after a 429 before trying the same sample again.
const RETRY_MS = Number(process.env.BENCH_RETRY_MS || 15_000)
const MAX_RETRIES = Number(process.env.BENCH_RETRIES || 6)

const ALL_CASES = {
  greeting: "hey",
  math: "what is 2+2?",
  simple: "what is the capital of France?",
  explain: "explain what a mutex is in two sentences",
  coding: "fix this TypeScript error: Type 'string' is not assignable to type 'number'",
  research: "compare Postgres and SQLite for a write-heavy service",
}

const CASES = ONLY
  ? Object.fromEntries(
      Object.entries(ALL_CASES).filter(([name]) => ONLY.includes(name))
    )
  : ALL_CASES

if (!Object.keys(CASES).length) {
  console.error(`no matching cases; choose from ${Object.keys(ALL_CASES).join(",")}`)
  process.exit(1)
}

const chatId = "11111111-1111-1111-1111-111111111111"

/**
 * A fresh device identity per request.
 *
 * The guest allowance is five messages per device, so a single identity can
 * only ever produce five samples. Rotating the device is what a different
 * first-time visitor looks like, which is the population a latency benchmark
 * should describe. The upstream still rate limits bursts of new sessions, so
 * the loop paces itself and backs off on 429.
 */
function newDeviceCookie() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return `orlon_device=${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`
}

/**
 * Read the AI SDK data stream and split "the answer appeared" from "the answer
 * finished". Each line is `type:value`; `0:` carries visible text.
 */
async function once(text, { signal } = {}) {
  const started = performance.now()
  const response = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: newDeviceCookie(),
    },
    body: JSON.stringify({
      messages: [{ id: crypto.randomUUID(), role: "user", content: text }],
      model: "martllm:z-ai/glm-5.3-flash",
      chatId,
      userId: "local",
      isAuthenticated: false,
      enableSearch: false,
    }),
    signal,
  })

  const body = response.body
  if (!response.ok || !body) {
    // Read a little of the body so the server's reason is visible.
    const detail = body ? (await response.text()).slice(0, 200) : ""
    throw new Error(`${response.status} ${response.statusText} ${detail}`.trim())
  }

  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  let firstVisible = 0
  let visibleChars = 0
  let streamError = ""
  let bytes = 0

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value?.length ?? 0
    buffer += decoder.decode(value, { stream: true })

    // Only complete lines are meaningful; a chunk may end mid-line.
    let newline = buffer.indexOf("\n")
    while (newline !== -1) {
      const line = buffer.slice(0, newline)
      buffer = buffer.slice(newline + 1)
      if (line.startsWith("0:")) {
        try {
          const piece = JSON.parse(line.slice(2))
          if (typeof piece === "string" && piece.length > 0) {
            if (!firstVisible) firstVisible = performance.now() - started
            visibleChars += piece.length
          }
        } catch {
          // A malformed frame is not a token; ignore it rather than fail.
        }
      } else if (line.startsWith("3:")) {
        streamError = line.slice(2)
      }
      newline = buffer.indexOf("\n")
    }
  }

  const total = performance.now() - started
  if (streamError) throw new Error(`stream error: ${streamError.slice(0, 160)}`)
  if (!firstVisible) throw new Error("no visible token in the response")

  const streamingMs = Math.max(1, total - firstVisible)
  return {
    ttft: firstVisible,
    total,
    chars: visibleChars,
    // Characters per second once the answer has started.
    speed: (visibleChars / streamingMs) * 1000,
    timing: response.headers.get("server-timing") || "",
    bytes,
  }
}

/**
 * One sample, retried while the upstream is throttling.
 *
 * A 429 is not a product failure: it means this benchmark asked faster than one
 * identity is allowed to. Backing off and retrying keeps the sample real, and
 * the error rate then means "the product failed", which is what it should mean.
 */
async function sample(text, label, errors) {
  let last
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await once(text)
    } catch (error) {
      last = error
      const throttled = /^429\b/.test(error.message)
      if (!throttled || attempt === MAX_RETRIES) break
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
    }
  }
  errors.push(`${label}: ${last.message}`)
  return null
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
  return { median: at(0.5), p95: at(0.95), min: sorted[0], max: sorted[sorted.length - 1] }
}

function round(value) {
  return Number.isFinite(value) ? Math.round(value) : "—"
}

/** Run one category and return its rows: cold, warm, and the error rate. */
async function measure(name, text) {
  const cold = []
  const warm = []
  const errors = []
  let lastTiming = ""

  for (let i = 0; i < COLD_RUNS; i++) {
    const value = await sample(text, "cold", errors)
    if (value) cold.push(value)
    if (GAP_MS) await new Promise((resolve) => setTimeout(resolve, GAP_MS))
  }
  for (let i = 0; i < WARM_RUNS; i++) {
    const value = await sample(text, "warm", errors)
    if (value) warm.push(value)
    if (GAP_MS) await new Promise((resolve) => setTimeout(resolve, GAP_MS))
  }

  const ok = [...cold, ...warm]
  const attempts = COLD_RUNS + WARM_RUNS
  if (!ok.length) {
    return {
      case: name,
      n: 0,
      errors: `${errors.length}/${attempts}`,
      detail: errors[0],
    }
  }
  lastTiming = ok[ok.length - 1].timing
  const ttft = stats(ok.map((s) => s.ttft))
  const total = stats(ok.map((s) => s.total))
  const speed = stats(ok.map((s) => s.speed))
  const coldTtft = cold.length ? stats(cold.map((s) => s.ttft)) : null

  return {
    case: name,
    n: `${ok.length}/${attempts}`,
    errors: `${errors.length}/${attempts}`,
    "cold ttft ms": coldTtft ? round(coldTtft.median) : "—",
    "ttft median ms": round(ttft.median),
    "ttft p95 ms": round(ttft.p95),
    "total median ms": round(total.median),
    "total p95 ms": round(total.p95),
    "chars/s median": round(speed.median),
    "server-timing": lastTiming,
    ...(errors.length ? { detail: errors[0].slice(0, 80) } : {}),
  }
}

const rows = []
for (const [name, text] of Object.entries(CASES)) {
  rows.push(await measure(name, text))
}

console.table(rows)

const failures = rows.reduce(
  (sum, row) => sum + Number(String(row.errors).split("/")[0] || 0),
  0
)
const attempts = rows.reduce(
  (sum, row) => sum + Number(String(row.errors).split("/")[1] || 0),
  0
)
console.log(
  `\nerror rate: ${failures}/${attempts} (${((failures / Math.max(1, attempts)) * 100).toFixed(1)}%)`
)
