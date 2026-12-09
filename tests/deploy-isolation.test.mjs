import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const raw = readFileSync(new URL("../wrangler.prod.jsonc", import.meta.url), "utf8")
const config = JSON.parse(
  raw
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/,\s*([}\]])/g, "$1")
)

const STALE_VARS = ["ORLON_PUBLIC_ORIGIN"]

function parseWrangler(name) {
  const rawText = readFileSync(new URL(`../${name}`, import.meta.url), "utf8")
  return JSON.parse(
    rawText
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "")
      .replace(/,\s*([}\]])/g, "$1")
  )
}

test("production deploys only the V3 Worker on orlon.org", () => {
  assert.equal(config.name, "orlon-v3-prod")
  const patterns = (config.routes || []).map((route) => route.pattern)
  assert.ok(patterns.includes("orlon.org"), "V3 must own the canonical domain")
  assert.ok(patterns.includes("v3.orlon.org"), "the legacy V3 host must redirect")
  assert.ok(
    (config.services || []).some(
      (service) =>
        service.binding === "WEB" && service.service === "orlon-web"
    ),
    "the private search/runtime Worker stays behind the WEB binding"
  )
})

test("dev and prod wrangler configs are identical by design", () => {
  // They currently differ only by nothing: keep this honest so a future
  // divergent edit is a deliberate decision, not an accident.
  const dev = parseWrangler("wrangler.jsonc")
  assert.deepEqual(
    dev,
    config,
    "wrangler.jsonc must match wrangler.prod.jsonc unless split intentionally"
  )
})

test("no dead env vars in wrangler vars", () => {
  for (const stale of STALE_VARS) {
    assert.ok(
      !(stale in (config.vars || {})),
      `${stale} is not read by the app and must not be set`
    )
  }
  assert.ok(
    (config.vars?.ORLON_WEB_ORIGIN || "").length > 0,
    "ORLON_WEB_ORIGIN (the var the code reads) must be set"
  )
})
