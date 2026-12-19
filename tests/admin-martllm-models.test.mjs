/**
 * MartLLM manual curation in Admin → Models:
 *  - approve/dismiss/edit for `martllm:` ids are handled locally
 *  - approved models show in /config and the chat catalog
 *  - the chat selector labels gateway models with a source-API badge
 *
 * Storage is redirected to a temp dir via ORLON_ADMIN_DATA_DIR. No network:
 * the live catalog fetch is stubbed where needed.
 */
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"

const dataDir = mkdtempSync(path.join(tmpdir(), "orlon-martllm-models-"))
process.env.ORLON_ADMIN_DATA_DIR = dataDir
process.env.ORLON_ADMIN_SECRET = "test-admin-secret-for-martllm-models"

const store = await import("../lib/admin/martllm-model-store.ts")
const server = await import("../lib/admin/martllm-models-server.ts")
const gpuStore = await import("../lib/admin/gpurouter-model-store.ts")
const gpuServer = await import("../lib/admin/gpurouter-models-server.ts")
const gatewayServer = await import("../lib/admin/gateway-models-server.ts")
const weightUi = readFileSync(
  new URL("../app/admin/model-weight-ui.tsx", import.meta.url),
  "utf8"
)
const modelsPage = readFileSync(
  new URL("../app/admin/models/page.tsx", import.meta.url),
  "utf8"
)
const route = readFileSync(
  new URL("../app/api/admin/[...path]/route.ts", import.meta.url),
  "utf8"
)
const selector = readFileSync(
  new URL(
    "../components/common/model-selector/base.tsx",
    import.meta.url
  ),
  "utf8"
)
const catalog = readFileSync(
  new URL("../lib/orlon/catalog.ts", import.meta.url),
  "utf8"
)
const chatRoute = readFileSync(
  new URL("../app/api/chat/route.ts", import.meta.url),
  "utf8"
)

const sample = {
  id: "martllm:anthropic/claude-sonnet-5",
  catalogId: "anthropic/claude-sonnet-5",
  name: "Claude Sonnet 5",
  tier: "pro",
  unlimited: false,
  vision: true,
  reasoning: true,
  tools: true,
  context: 1000000,
  inputUsd: 3,
  outputUsd: 15,
}

test("approve persists and survives a re-read", async () => {
  await store.approveMartLLMModel(sample)
  const state = await store.readMartLLMModelState()
  assert.equal(state.approved.length, 1)
  assert.equal(state.approved[0].id, sample.id)
  assert.equal(state.approved[0].tier, "pro")
})

test("dismiss removes from approved and hides from pending", async () => {
  await store.dismissMartLLMModel(sample.id)
  const state = await store.readMartLLMModelState()
  assert.equal(state.approved.length, 0)
  assert.ok(state.dismissed.includes(sample.id))
})

test("approve after dismiss clears the dismissal", async () => {
  await store.approveMartLLMModel(sample)
  const state = await store.readMartLLMModelState()
  assert.ok(!state.dismissed.includes(sample.id))
  assert.equal(state.approved.length, 1)
})

test("edit patches approved model and rejects unknown ids", async () => {
  const state = await store.editMartLLMModel(sample.id, {
    name: "Claude Sonnet 5 (edited)",
    inputUsd: 2.5,
  })
  const edited = state.approved.find((m) => m.id === sample.id)
  assert.equal(edited.name, "Claude Sonnet 5 (edited)")
  assert.equal(edited.inputUsd, 2.5)
  await assert.rejects(
    () => store.editMartLLMModel("martllm:nope/nope", { name: "x" }),
    /not found/
  )
})

test("removed list hides approved models from the served catalog", async () => {
  await store.setMartLLMRemovedList([sample.id])
  const served = await server.getApprovedMartLLMModels()
  assert.equal(served.length, 0)
  await store.setMartLLMRemovedList([])
  const restored = await server.getApprovedMartLLMModels()
  assert.equal(restored.length, 1)
})

test("approved model converts to a direct MartLLM ModelConfig", async () => {
  const [model] = await server.getApprovedMartLLMModels()
  assert.equal(model.id, sample.id)
  assert.equal(model.provider, "Anthropic")
  assert.equal(model.providerId, "martllm")
  assert.equal(model.contextWindow, 1000000)
  assert.equal(model.inputCost, 2.5)
  assert.equal(model.orlonTier, "pro")
  assert.equal(typeof model.apiSdk, "function")
  const sdkModel = model.apiSdk("ull_test")
  assert.equal(sdkModel.modelId, "anthropic/claude-sonnet-5")
})

test("gpurouter manual store persists price overrides and usageWeight and merges into gateway catalog", async () => {
  await gpuStore.approveGpuRouterModel({
    id: "gpurouter:qwen/qwen3-32b",
    catalogId: "qwen/qwen3-32b",
    name: "Qwen 3 32B",
    tier: "plus",
    unlimited: false,
    usageWeight: 2.25,
    vision: false,
    reasoning: true,
    tools: true,
    context: 131072,
    inputUsd: 0.25,
    outputUsd: 0.75,
  })
  const [gpuModel] = await gpuServer.getApprovedGpuRouterModels()
  assert.equal(gpuModel.id, "gpurouter:qwen/qwen3-32b")
  assert.equal(gpuModel.providerId, "gpu-router")
  assert.equal(gpuModel.orlonTier, "plus")
  assert.equal(gpuModel.inputCost, 0.25)
  assert.equal(gpuModel.outputCost, 0.75)

  const combined = await gatewayServer.getApprovedGatewayModels()
  assert.ok(combined.some((m) => m.id === sample.id))
  assert.ok(combined.some((m) => m.id === "gpurouter:qwen/qwen3-32b"))

  await gpuStore.editGpuRouterModel("gpurouter:qwen/qwen3-32b", {
    tier: "off",
    codeTier: "plus",
    usageWeight: 1.5,
    codeUsageWeight: 2,
    priceOverride: true,
  })
  assert.equal((await gpuServer.getApprovedGpuRouterModels()).length, 0)
  const storedAfterOff = await gpuStore.readGpuRouterModelState()
  const savedRow = storedAfterOff.approved.find(
    (m) => m.id === "gpurouter:qwen/qwen3-32b"
  )
  assert.equal(savedRow?.tier, "off")
  assert.equal(savedRow?.usageWeight, 1.5)
  assert.equal(savedRow?.priceOverride, true)
  // Legacy Code-only fields are no longer written or returned.
  assert.equal("codeTier" in (savedRow ?? {}), false)
  assert.equal("codeUsageWeight" in (savedRow ?? {}), false)

  await gpuStore.removeGpuRouterModel("gpurouter:qwen/qwen3-32b")
  assert.equal((await gpuServer.getApprovedGpuRouterModels()).length, 0)
})

test("admin proxy handles gateway approve/dismiss/edit/tier/remove and preserves stampedModels", () => {
  assert.match(route, /handleGatewayModelAction/)
  assert.match(route, /mergeGatewayPendingIntoNewModels/)
  assert.match(route, /path === "\/models\/approve"/)
  assert.match(route, /path === "\/models\/tier"/)
  assert.match(route, /path === "\/models\/remove"/)
  assert.match(route, /path === "\/code\/models"/)
  assert.match(route, /GATEWAY_TIERS = new Set\(\["free", "plus", "pro", "off"\]\)/)
  assert.match(route, /stampedModels/)
  assert.match(route, /invalidateOrlonCatalog/)
  assert.match(route, /fetchMartLLMCatalog/)
  assert.match(route, /fetchEnrichedGpuRouterCatalog/)
})

test("code-chat gateway requires verified bearer session, explicit prefix, and approved tier gating", () => {
  const codeChatRoute = readFileSync(
    new URL("../app/api/orlon/code-chat/[[...path]]/route.ts", import.meta.url),
    "utf8"
  )
  assert.match(codeChatRoute, /isValidToken/)
  assert.match(codeChatRoute, /getSession/)
  assert.doesNotMatch(codeChatRoute, /readCookie/)
  assert.match(codeChatRoute, /if \(!gateway\)/)
  assert.match(codeChatRoute, /effectiveTier === "off"/)
  assert.match(codeChatRoute, /PLAN_RANK\[session\.user\.plan\]/)
})

test("chat catalog and gate serve approved gateway models", () => {
  assert.match(catalog, /getApprovedGatewayModels/)
  assert.match(chatRoute, /model\.startsWith\("martllm:"\)/)
  assert.match(chatRoute, /model\.startsWith\("gpurouter:"\)/)
  assert.match(chatRoute, /model\.startsWith\("tokenrouter:"\)/)
  assert.match(chatRoute, /getApprovedGatewayModels/)
})

test("admin UI exposes provider filters, in/out price badges, and chat multipliers", () => {
  assert.match(weightUi, /formatMoneyPerMillion/)
  assert.match(weightUi, /UsageWeightControl/)
  assert.match(modelsPage, /All providers/)
  assert.match(modelsPage, /setWeight/)
  assert.match(modelsPage, /modelPriceIn/)
  assert.match(modelsPage, /modelPriceOut/)
})

test("chat selector groups by company and hides router source badges from users", () => {
  assert.doesNotMatch(selector, /SourceApiBadge/)
  assert.match(selector, /groupModelsByProvider/)
  assert.match(selector, /cleanModelDisplayName/)
})

test("gateway catalog fetchers retry unauthenticated when an invalid key returns 401", async () => {
  const { fetchMartLLMCatalog } = await import("../lib/martllm.ts")
  const { fetchGpuRouterCatalog } = await import("../lib/gpurouter.ts")
  const prevFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    const auth = new Headers(init?.headers).get("Authorization")
    calls.push({ url: String(url), hasAuth: Boolean(auth) })
    if (auth) {
      return new Response(JSON.stringify({ error: { message: "Invalid key" } }), {
        status: 401,
      })
    }
    return new Response(
      JSON.stringify({
        data: [
          {
            id: "openai/gpt-4.1",
            available: true,
            type: "chat",
            endpoints: ["/v1/chat/completions"],
            pricing: { list_input_usd: 2, list_output_usd: 8 },
          },
        ],
      }),
      { status: 200 }
    )
  }
  try {
    const mart = await fetchMartLLMCatalog("bad_key", { force: true })
    assert.equal(mart.length, 1)
    assert.equal(mart[0].catalogId, "openai/gpt-4.1")
    const gpu = await fetchGpuRouterCatalog("bad_key", { force: true })
    assert.equal(gpu.length, 1)
    assert.equal(gpu[0].catalogId, "openai/gpt-4.1")
    assert.deepEqual(
      calls.map((c) => c.hasAuth),
      [true, false, true, false]
    )
  } finally {
    globalThis.fetch = prevFetch
  }
})

test("cleanup temp data dir", () => {
  rmSync(dataDir, { recursive: true, force: true })
})
