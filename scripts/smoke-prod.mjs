#!/usr/bin/env node
// Deployment smoke test for the public site. It is intentionally read-only:
// no guest chat is sent and no quota is used. Run it after every deploy.
const base = (process.env.ORLON_SMOKE_BASE || "https://orlon.org").replace(/\/$/, "")
const timeout = Number(process.env.ORLON_SMOKE_TIMEOUT_MS || 15_000)

const checks = []
async function check(name, path, { status = 200, json, body, location } = {}) {
  const started = Date.now()
  try {
    const response = await fetch(base + path, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeout),
      headers: { "User-Agent": "Orlon-smoke" },
    })
    const text = await response.text()
    let parsed = null
    try {
      parsed = JSON.parse(text)
    } catch {
      /* HTML or plain text */
    }
    const problems = []
    if (response.status !== status)
      problems.push(`expected ${status}, got ${response.status}`)
    if (location && response.headers.get("location") !== location)
      problems.push("unexpected redirect destination")
    if (json && !json(parsed)) problems.push("unexpected JSON")
    if (body && !body(text)) problems.push("unexpected body")
    checks.push({ name, ok: problems.length === 0, detail: problems.join("; ") || `${response.status} · ${Date.now() - started}ms` })
  } catch (error) {
    checks.push({ name, ok: false, detail: String(error?.message || error).slice(0, 160) })
  }
}

await Promise.all([
  check("health", "/api/health", {
    json: (data) => data?.status === "ok" && data?.storage === "d1",
  }),
  check("home", "/", { body: (text) => /Orlon/.test(text) }),
  check("chat alias", "/chat", { status: 307 }),
  check("models", "/api/models", {
    json: (data) => Array.isArray(data?.models) && data.models.some((model) => model.id === "orlon/auto"),
  }),
  check("google status", "/api/orlon/account/google", {
    json: (data) => typeof data?.available === "boolean",
  }),
  check("memory authorization", "/api/orlon/memories", { status: 401 }),
  check("discover", "/api/orlon/discover/categories", {
    json: (data) => Array.isArray(data?.categories),
  }),
  check("community images", "/create/community"),
  check("create 3D", "/create/3d"),
  check("privacy", "/privacy"),
  check("terms", "/terms"),
  check("contact alias", "/contact", { status: 307, location: "https://discord.gg/etYm7JRXSy" }),
  check("upgrade", "/upgrade"),
  check("sitemap", "/sitemap.xml", { body: (text) => /<urlset/.test(text) }),
  check("robots", "/robots.txt", { body: (text) => /Sitemap:/.test(text) }),
])

const width = Math.max(...checks.map((entry) => entry.name.length))
for (const entry of checks.sort((a, b) => Number(a.ok) - Number(b.ok))) {
  console.log(`${entry.ok ? "ok  " : "FAIL"}  ${entry.name.padEnd(width)}  ${entry.detail}`)
}
const failed = checks.filter((entry) => !entry.ok)
if (failed.length) {
  console.error(`\n${failed.length} production check${failed.length === 1 ? "" : "s"} failed: ${base}`)
  process.exit(1)
}
console.log(`\nproduction smoke passed: ${base}`)
