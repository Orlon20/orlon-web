/**
 * MartLLM in the admin API keys panel (/admin/keys):
 *  - the proxy merges a MARTLLM_KEY row into GET /platform-keys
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
  path.join(tmpdir(), "orlon-martllm-keys-")
)
process.env.ORLON_ADMIN_SECRET = "test-admin-secret-for-martllm-keys"

const store = await import("../lib/admin/martllm-key-store.ts")
const route = readFileSync(
  new URL("../app/api/admin/[...path]/route.ts", import.meta.url),
  "utf8"
)
const page = readFileSync(
  new URL("../app/admin/keys/page.tsx", import.meta.url),
  "utf8"
)

test("proxy merges MARTLLM_KEY into the platform-keys list", () => {
  assert.match(route, /appendMartLLMKeyToList/)
  assert.match(route, /MARTLLM_PLATFORM_KEY_NAME/)
  assert.match(route, /method === "GET" && path === "\/platform-keys"/)
})

test("proxy handles MartLLM save/delete/check locally", () => {
  assert.match(route, /handleMartLLMPlatformKey/)
  assert.match(route, /saveMartLLMKey/)
  assert.match(route, /deleteMartLLMKey/)
  assert.match(route, /pingMartLLM\(MARTLLM_CHECK_MODEL, key\)/)
})

test("panel renders non-core keys under Direct model routes", () => {
  assert.match(page, /"Direct model routes"/)
  assert.match(page, /!main\.includes\(k\)/)
})

test("saved key is encrypted at rest, masked, and removable", async () => {
  const saved = await store.saveMartLLMKey("ull_dashboard_secret_1234")
  assert.equal(saved.lastFour, "1234")
  assert.match(saved.encrypted, /^v1\./)
  assert.ok(!saved.encrypted.includes("dashboard_secret"))

  const dir = process.env.ORLON_ADMIN_DATA_DIR
  const onDisk = readFileSync(path.join(dir, "martllm-key.json"), "utf8")
  assert.ok(!onDisk.includes("ull_dashboard_secret_1234"))

  assert.equal(await store.dashboardMartLLMKey(), "ull_dashboard_secret_1234")

  const view = await store.martllmKeyView(saved)
  assert.equal(view.name, "MARTLLM_KEY")
  assert.equal(view.label, "MartLLM")
  assert.equal(view.source, "dashboard")
  assert.equal(view.lastFour, "1234")
  assert.equal(view.unreadable, false)

  assert.equal(await store.deleteMartLLMKey(), true)
  assert.equal(await store.dashboardMartLLMKey(), null)
  const after = await store.martllmKeyView(null)
  assert.equal(after.source, process.env.MARTLLM_API_KEY ? "cloudflare" : "missing")
})

test("runtime resolution: explicit > dashboard > environment", async () => {
  const savedEnv = process.env.MARTLLM_API_KEY
  delete process.env.MARTLLM_API_KEY
  try {
    await store.saveMartLLMKey("ull_dashboard_wins")
    process.env.MARTLLM_API_KEY = "ull_env_loses"

    const { resolveMartLLMApiKey } = await import(
      "../lib/martllm-server.ts"
    )
    const { martllmApiKey } = await import("../lib/martllm.ts")
    assert.equal(await resolveMartLLMApiKey(), "ull_dashboard_wins")
    assert.equal(await resolveMartLLMApiKey("ull_explicit"), "ull_explicit")
    // The synchronous helper stays environment-only by design.
    assert.equal(martllmApiKey(), "ull_env_loses")

    process.env.MARTLLM_API_KEY = "ull_env_back"
    await store.deleteMartLLMKey()
    assert.equal(await resolveMartLLMApiKey(), "ull_env_back")
  } finally {
    if (savedEnv === undefined) delete process.env.MARTLLM_API_KEY
    else process.env.MARTLLM_API_KEY = savedEnv
    await store.deleteMartLLMKey().catch(() => undefined)
    rmSync(process.env.ORLON_ADMIN_DATA_DIR, { recursive: true, force: true })
  }
})
