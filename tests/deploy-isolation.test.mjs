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
