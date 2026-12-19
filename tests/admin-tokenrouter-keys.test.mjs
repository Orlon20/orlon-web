/**
 * TokenRouter in the admin API keys panel (/admin/keys):
 *  - the proxy merges a TOKENROUTER_KEY row into GET /platform-keys
 *  - save/delete/check for that key are handled locally, never proxied
 *  - the saved key is encrypted at rest and beats the environment key
 *
 * Storage is redirected to a temp dir via ORLON_ADMIN_DATA_DIR, so no real
 * key material touches the repo. No network: fetch is stubbed.
 */
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"

process.env.ORLON_ADMIN_DATA_DIR = mkdtempSync(
  path.join(tmpdir(), "orlon-tokenrouter-keys-")
)
process.env.ORLON_ADMIN_SECRET = "test-admin-secret-for-tokenrouter-keys"

const store = await import("../lib/admin/tokenrouter-key-store.ts")
const route = readFileSync(
  new URL("../app/api/admin/[...path]/route.ts", import.meta.url),
  "utf8"
)
const page = readFileSync(
  new URL("../app/admin/keys/page.tsx", import.meta.url),
  "utf8"
)

test("proxy merges TOKENROUTER_KEY into the platform-keys list", () => {
  assert.match(route, /appendTokenRouterKeyToList/)
  assert.match(route, /TOKENROUTER_PLATFORM_KEY_NAME/)
  assert.match(route, /method === "GET" && path === "\/platform-keys"/)
})

test("proxy handles TokenRouter save/delete/check locally", () => {
  assert.match(route, /handleTokenRouterPlatformKey/)
  assert.match(route, /saveTokenRouterKey/)
  assert.match(route, /deleteTokenRouterKey/)
  assert.match(route, /pingTokenRouter\(TOKENROUTER_CHECK_MODEL, key\)/)
})

test("panel renders non-core keys under Direct model routes", () => {
  assert.match(page, /"Direct model routes"/)
  assert.match(page, /!main\.includes\(k\)/)
})

test("saved key is encrypted at rest, masked, and removable", async () => {
  const saved = await store.saveTokenRouterKey("tr_dashboard_secret_1234")
  assert.equal(saved.lastFour, "1234")
  assert.match(saved.encrypted, /^v1\./)
  assert.ok(!saved.encrypted.includes("dashboard_secret"))

  const dir = process.env.ORLON_ADMIN_DATA_DIR
  const onDisk = readFileSync(path.join(dir, "tokenrouter-key.json"), "utf8")
  assert.ok(!onDisk.includes("tr_dashboard_secret_1234"))

  assert.equal(await store.dashboardTokenRouterKey(), "tr_dashboard_secret_1234")

  const view = await store.tokenrouterKeyView(saved)
  assert.equal(view.name, "TOKENROUTER_KEY")
  assert.equal(view.label, "TokenRouter")
  assert.equal(view.source, "dashboard")
  assert.equal(view.lastFour, "1234")
  assert.equal(view.unreadable, false)

  assert.equal(await store.deleteTokenRouterKey(), true)
  assert.equal(await store.dashboardTokenRouterKey(), null)
  const after = await store.tokenrouterKeyView(null)
  assert.equal(
    after.source,
    process.env.TOKENROUTER_API_KEY || process.env.TOKEN_ROUTER_API_KEY
      ? "cloudflare"
      : "missing"
  )
})

test("runtime resolution: explicit > dashboard > environment", async () => {
  const savedEnv = process.env.TOKENROUTER_API_KEY
  const savedAlt = process.env.TOKEN_ROUTER_API_KEY
  delete process.env.TOKENROUTER_API_KEY
  delete process.env.TOKEN_ROUTER_API_KEY
  try {
    await store.saveTokenRouterKey("tr_dashboard_wins")
    process.env.TOKENROUTER_API_KEY = "tr_env_loses"

    const { resolveTokenRouterApiKey } = await import(
      "../lib/tokenrouter-server.ts"
    )
    const { tokenrouterApiKey } = await import("../lib/tokenrouter.ts")
    assert.equal(await resolveTokenRouterApiKey(), "tr_dashboard_wins")
    assert.equal(await resolveTokenRouterApiKey("tr_explicit"), "tr_explicit")
    // The synchronous helper stays environment-only by design.
    assert.equal(tokenrouterApiKey(), "tr_env_loses")

    process.env.TOKENROUTER_API_KEY = "tr_env_back"
    await store.deleteTokenRouterKey()
    assert.equal(await resolveTokenRouterApiKey(), "tr_env_back")
  } finally {
    if (savedEnv === undefined) delete process.env.TOKENROUTER_API_KEY
    else process.env.TOKENROUTER_API_KEY = savedEnv
    if (savedAlt === undefined) delete process.env.TOKEN_ROUTER_API_KEY
    else process.env.TOKEN_ROUTER_API_KEY = savedAlt
    await store.deleteTokenRouterKey().catch(() => undefined)
    rmSync(process.env.ORLON_ADMIN_DATA_DIR, { recursive: true, force: true })
  }
})
