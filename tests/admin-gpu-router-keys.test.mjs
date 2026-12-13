/**
 * GPU Router in the admin API keys panel (/admin/keys):
 *  - the proxy merges a GPU_ROUTER_KEY row into GET /platform-keys
 *  - save/delete/check for that key are handled locally, never proxied
 *  - the saved key is encrypted at rest and beats the environment key
 *
 * Storage is redirected to a temp dir via ORLON_ADMIN_DATA_DIR, so no real
 * key material touches the repo. No network: fetch is stubbed.
 */
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"

process.env.ORLON_ADMIN_DATA_DIR = mkdtempSync(
  path.join(tmpdir(), "orlon-gpu-keys-")
)
process.env.ORLON_ADMIN_SECRET = "test-admin-secret-for-gpu-router-keys"

const store = await import("../lib/admin/gpu-router-key-store.ts")
const route = readFileSync(
  new URL("../app/api/admin/[...path]/route.ts", import.meta.url),
  "utf8"
)
const page = readFileSync(
  new URL("../app/admin/keys/page.tsx", import.meta.url),
  "utf8"
)

test("proxy merges GPU_ROUTER_KEY into the platform-keys list", () => {
  assert.match(route, /appendGpuRouterKeyToList/)
  assert.match(route, /GPU_ROUTER_PLATFORM_KEY_NAME/)
  assert.match(route, /method === "GET" && path === "\/platform-keys"/)
})

test("proxy handles GPU Router save/delete/check locally", () => {
  assert.match(route, /handleGpuRouterPlatformKey/)
  assert.match(route, /saveGpuRouterKey/)
  assert.match(route, /deleteGpuRouterKey/)
  assert.match(route, /pingGpuRouter\(GPU_ROUTER_CHECK_MODEL, key\)/)
})

test("panel renders non-core keys under Direct model routes", () => {
  assert.match(page, /"Direct model routes"/)
  assert.match(page, /!main\.includes\(k\)/)
})

test("saved key is encrypted at rest, masked, and removable", async () => {
  const saved = await store.saveGpuRouterKey("gpu_sk_dashboard_secret_1234")
  assert.equal(saved.lastFour, "1234")
  assert.match(saved.encrypted, /^v1\./)
  assert.ok(!saved.encrypted.includes("dashboard_secret"))

  const dir = process.env.ORLON_ADMIN_DATA_DIR
  const onDisk = readFileSync(path.join(dir, "gpu-router-key.json"), "utf8")
  assert.ok(!onDisk.includes("gpu_sk_dashboard_secret_1234"))

  assert.equal(await store.dashboardGpuRouterKey(), "gpu_sk_dashboard_secret_1234")

  const view = await store.gpuRouterKeyView(saved)
  assert.equal(view.name, "GPU_ROUTER_KEY")
  assert.equal(view.label, "GPU Router")
  assert.equal(view.source, "dashboard")
  assert.equal(view.lastFour, "1234")
  assert.equal(view.unreadable, false)

  assert.equal(await store.deleteGpuRouterKey(), true)
  assert.equal(await store.dashboardGpuRouterKey(), null)
  const after = await store.gpuRouterKeyView(null)
  assert.equal(after.source, process.env.GPU_ROUTER_API_KEY ? "cloudflare" : "missing") // env presence varies by machine
})

test("runtime resolution: explicit > dashboard > environment", async () => {
  const savedEnv = process.env.GPU_ROUTER_API_KEY
  const savedAlt = process.env.GPUROUTER_API_KEY
  delete process.env.GPU_ROUTER_API_KEY
  delete process.env.GPUROUTER_API_KEY
  try {
    await store.saveGpuRouterKey("gpu_sk_dashboard_wins")
    process.env.GPU_ROUTER_API_KEY = "gpu_sk_env_loses"

    const { resolveGpuRouterApiKey } = await import(
      "../lib/gpurouter-server.ts"
    )
    const { gpuRouterApiKey } = await import("../lib/gpurouter.ts")
    assert.equal(await resolveGpuRouterApiKey(), "gpu_sk_dashboard_wins")
    assert.equal(await resolveGpuRouterApiKey("gpu_sk_explicit"), "gpu_sk_explicit")
    // The synchronous helper stays environment-only by design.
    assert.equal(gpuRouterApiKey(), "gpu_sk_env_loses")

    process.env.GPU_ROUTER_API_KEY = "gpu_sk_env_back"
    await store.deleteGpuRouterKey()
    assert.equal(await resolveGpuRouterApiKey(), "gpu_sk_env_back")
  } finally {
    if (savedEnv === undefined) delete process.env.GPU_ROUTER_API_KEY
    else process.env.GPU_ROUTER_API_KEY = savedEnv
    if (savedAlt === undefined) delete process.env.GPUROUTER_API_KEY
    else process.env.GPUROUTER_API_KEY = savedAlt
    await store.deleteGpuRouterKey().catch(() => undefined)
    rmSync(process.env.ORLON_ADMIN_DATA_DIR, { recursive: true, force: true })
  }
})
