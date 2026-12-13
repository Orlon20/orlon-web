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

test("admin proxy handles martllm approve/dismiss/edit/tier/remove and preserves stampedModels", () => {
  assert.match(route, /handleMartLLMModelAction/)
  assert.match(route, /mergeMartLLMPendingIntoNewModels/)
  assert.match(route, /path === "\/models\/approve"/)
  assert.match(route, /path === "\/models\/tier"/)
  assert.match(route, /path === "\/models\/remove"/)
  assert.match(route, /stampedModels/)
  assert.match(route, /needsMartCatalog/)
  assert.match(route, /invalidateOrlonCatalog/)
  assert.match(route, /fetchMartLLMCatalog/)
})

test("chat catalog and gate serve approved MartLLM models", () => {
  assert.match(catalog, /getApprovedMartLLMModels/)
  assert.match(chatRoute, /model\.startsWith\("martllm:"\)/)
  assert.match(chatRoute, /getApprovedMartLLMModels/)
})

test("chat selector groups by company and hides router source badges from users", () => {
  assert.doesNotMatch(selector, /SourceApiBadge/)
  assert.match(selector, /companyLabelForModel/)
  assert.match(selector, /cleanModelDisplayName/)
})

test("cleanup temp data dir", () => {
  rmSync(dataDir, { recursive: true, force: true })
})
