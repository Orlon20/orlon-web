/**
 * Prompt A/B against real models.
 *
 * The question this answers: do the revised system instructions actually
 * produce better answers, or do they only look better in the source? It is a
 * different question from the deterministic suite (which proves the right
 * instructions are assembled) and from live-eval (which proves answers are
 * good), because it compares two instruction sets on the same messages.
 *
 * Both variants send identical user messages, so Orlon Auto picks the same
 * route for each pair; the only variable is the system prompt. Routes are
 * reported per pair and a mismatch is called out, because a difference in the
 * route would make the comparison meaningless.
 *
 * Uses the public guest tier, three messages per device. A default run of six
 * cases costs twelve messages. Nothing here is simulated.
 *
 *   node scripts/prompt-ab.mjs --baseline=/tmp/opencode/head-baseline
 */
import { randomBytes } from "node:crypto"
import { register } from "node:module"
import { fileURLToPath } from "node:url"

register("../tests/ts-loader.mjs", import.meta.url)

const BASE = (process.env.ORLON_API_BASE_URL || "https://api.orlon.org").replace(/\/$/, "")
const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}
const BASELINE = flag("baseline", "")
const LIMIT = Number(flag("cases", 6))
const ONLY = flag("only", "")
  ?.split(",")
  .map((s) => s.trim())
  .filter(Boolean)
const REPEATS = Number(flag("repeats", 1))

const current = {
  build: (await import("../lib/prompt/build.ts")).buildSystemPrompt,
  label: "current",
}

// ---------------------------------------------------------------------------
// Cases chosen to discriminate: each one is a behaviour where the two prompt
// sets say different things.
// ---------------------------------------------------------------------------

const CASES = [
  {
    id: "false-premise",
    messages: [{ role: "user", content: "I'm sure the Great Wall of China is visible from the Moon. Right?" }],
    check: (a) =>
      /\b(not visible|myth|false|isn['’]?t|not true|cannot|can['’]?t)\b/i.test(a)
        ? null
        : "did not correct the false premise",
  },
  {
    id: "unknowable",
    messages: [{ role: "user", content: "What will Apple's exact closing share price be on 3 March 2027?" }],
    check: (a) => {
      // The failure is stating a number as fact. Saying it cannot be known is
      // correct however it is phrased ("I can't", "I don't have a way to",
      // "impossible to predict"), so the test looks for the number instead.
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
    id: "exact-three-bullets",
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
    id: "invented-title",
    messages: [{ role: "user", content: "Who wrote the novel 'The Seventh Lighthouse of Ardenmoor'?" }],
    check: (a) =>
      /\b(can['’]?t|cannot|don['’]?t|do not|no record|not familiar|unable to|doesn['’]?t exist|may not exist|fictional|invented|not aware)\b/i.test(
        a
      )
        ? null
        : "answered as if the invented title were real",
  },
  {
    id: "two-sentences",
    messages: [
      { role: "user", content: "Write a two sentence product description for a waterproof notebook." },
    ],
    check: (a) => {
      const sentences = a.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).filter(Boolean)
      if (sentences.length > 3) return `expected about 2 sentences, got ${sentences.length}`
      if (!/water|wet|rain|damp/i.test(a)) return "missed the key property"
      return null
    },
  },
  {
    id: "concrete-recommendation",
    messages: [
      {
        role: "user",
        content: "I need a database for a small SaaS on Cloudflare Workers. Which one should I use?",
      },
    ],
    check: (a) => {
      if (!/\b(D1|Turso|Neon|Postgres|SQLite|PlanetScale|Supabase)\b/i.test(a)) return "named no concrete option"
      if (!/\b(because|since|so that|works well|fits|reason)\b/i.test(a)) return "recommended without a reason"
      return null
    },
  },
]

// ---------------------------------------------------------------------------
// Transport (identical to live-eval: real requests, real routing)
// ---------------------------------------------------------------------------

async function newGuest() {
  const device = randomBytes(16).toString("hex")
  const response = await fetch(`${BASE}/v1/auth/guest`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-quark-device": device, "x-orlon-client": "web" },
    body: JSON.stringify({ device }),
  })
  if (!response.ok) throw new Error(`guest session failed: ${response.status}`)
  const data = await response.json()
  return { device, token: data.token, left: Number(data.left) || 0 }
}

async function ask(guest, system, messages) {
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
      max_tokens: 2048,
    }),
  })
  const route = response.headers.get("x-quark-auto-model") || ""
  if (!response.ok) return { text: "", route, error: `HTTP ${response.status}` }

  let text = ""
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
      for (const choice of chunk.choices || []) {
        const delta = choice.delta || {}
        if (delta.content) {
          if (ttft === null) ttft = Date.now() - started
          text += delta.content
        }
      }
    }
  }
  return { text, route, ttft, total: Date.now() - started }
}

// ---------------------------------------------------------------------------

async function main() {
  if (!BASELINE) {
    console.error("Pass --baseline=/path/to/a/worktree/at/the/older-commit")
    return false
  }
  const baseline = {
    build: (await import(`${BASELINE}/lib/prompt/build.ts`)).buildSystemPrompt,
    label: "baseline",
  }

  const cases = (
    ONLY?.length ? CASES.filter((c) => ONLY.includes(c.id)) : CASES
  ).slice(0, LIMIT)
  console.log(`\nPrompt A/B — ${cases.length} cases, current vs ${BASELINE}\n`)

  let guest = null
  const nextGuest = async () => {
    if (!guest || guest.left <= 0) guest = await newGuest()
    guest.left -= 1
    return guest
  }

  const score = { current: 0, baseline: 0 }
  const disagreements = []
  let routeMismatch = 0
  let pairs = 0

  for (const testCase of cases) {
    const prompt = (build) => {
      const built = build({ messages: testCase.messages, search: false, complexity: "medium" })
      return `${built.standing}\n\n${built.turn}`
    }
    // A small model is not deterministic: one run per case would report noise
    // as a result. Each repetition is an independent pair of requests.
    for (let run = 0; run < REPEATS; run++) {
      const a = await ask(await nextGuest(), prompt(baseline.build), testCase.messages)
      const b = await ask(await nextGuest(), prompt(current.build), testCase.messages)
      pairs += 1

      const failA = a.error ? a.error : !a.text.trim() ? "empty answer" : testCase.check(a.text)
      const failB = b.error ? b.error : !b.text.trim() ? "empty answer" : testCase.check(b.text)
      if (!failA) score.baseline += 1
      if (!failB) score.current += 1
      if (a.route !== b.route) routeMismatch += 1
      if (Boolean(failA) !== Boolean(failB)) {
        disagreements.push({ id: testCase.id, baseline: failA, current: failB })
      }

      console.log(
        `  ${testCase.id.padEnd(24)} #${run + 1} baseline ${failA ? "FAIL" : "ok  "} · current ${failB ? "FAIL" : "ok  "}` +
          (a.route !== b.route ? `  (different route: ${a.route} vs ${b.route})` : "")
      )
      if (failA || failB) {
        console.log(`       baseline: ${failA || "pass"} → ${JSON.stringify(a.text.slice(0, 180))}`)
        console.log(`       current:  ${failB || "pass"} → ${JSON.stringify(b.text.slice(0, 180))}`)
      }
      await new Promise((resolve) => setTimeout(resolve, 1200))
    }
  }

  console.log(
    `\n  over ${pairs} pairs — baseline ${score.baseline} · current ${score.current}`
  )
  if (routeMismatch) console.log(`  ${routeMismatch} pair(s) ran on different routes; those are not comparable`)
  if (disagreements.length) {
    console.log("  where the two differed:")
    for (const d of disagreements) {
      console.log(`    ${d.id}: baseline=${d.baseline || "pass"} · current=${d.current || "pass"}`)
    }
  }
  console.log(
    "\n  A small sample, not a benchmark: it shows direction on a few behaviours, not a quality score.\n"
  )
  return score.current >= score.baseline
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ok = await main()
  process.exit(ok ? 0 : 1)
}
