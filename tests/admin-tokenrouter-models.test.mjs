/**
 * TokenRouter manual curation in Admin → Models:
 *  - approve/dismiss/edit/remove for `tokenrouter:` ids are handled locally
 *  - approved models show in /config and the chat/code catalogs
 *  - gateway meta carries the TokenRouter source badge and provider id
 *
 * Storage is redirected to a temp dir via ORLON_ADMIN_DATA_DIR. No network:
 * the live catalog fetch is stubbed where needed.
 */
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"

const dataDir = mkdtempSync(path.join(tmpdir(), "orlon-tokenrouter-models-"))
process.env.ORLON_ADMIN_DATA_DIR = dataDir
process.env.ORLON_ADMIN_SECRET = "test-admin-secret-for-tokenrouter-models"

const store = await import("../lib/admin/tokenrouter-model-store.ts")
const server = await import("../lib/admin/tokenrouter-models-server.ts")
const gatewayServer = await import("../lib/admin/gateway-models-server.ts")
const route = readFileSync(
  new URL("../app/api/admin/[...path]/route.ts", import.meta.url),
  "utf8"
)
const chatRoute = readFileSync(
  new URL("../app/api/chat/route.ts", import.meta.url),
  "utf8"
)

const sample = {
  id: "tokenrouter:anthropic/claude-sonnet-5",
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
  await store.approveTokenRouterModel(sample)
  const state = await store.readTokenRouterModelState()
  assert.equal(state.approved.length, 1)
  assert.equal(state.approved[0].id, sample.id)
  assert.equal(state.approved[0].tier, "pro")
})

test("dismiss removes from approved and hides from pending", async () => {
  await store.dismissTokenRouterModel(sample.id)
  const state = await store.readTokenRouterModelState()
  assert.equal(state.approved.length, 0)
  assert.ok(state.dismissed.includes(sample.id))
})

test("approve after dismiss clears the dismissal", async () => {
  await store.approveTokenRouterModel(sample)
  const state = await store.readTokenRouterModelState()
  assert.ok(!state.dismissed.includes(sample.id))
  assert.equal(state.approved.length, 1)
})

test("edit patches approved model and rejects unknown ids", async () => {
  const state = await store.editTokenRouterModel(sample.id, {
    name: "Claude Sonnet 5 (edited)",
    inputUsd: 2.5,
  })
  const edited = state.approved.find((m) => m.id === sample.id)
  assert.equal(edited.name, "Claude Sonnet 5 (edited)")
  assert.equal(edited.inputUsd, 2.5)
  await assert.rejects(
    () => store.editTokenRouterModel("tokenrouter:nope/nope", { name: "x" }),
    /not found/
  )
})

test("removed list hides approved models from the served catalog", async () => {
  await store.setTokenRouterRemovedList([sample.id])
  const served = await server.getApprovedTokenRouterModels()
  assert.equal(served.length, 0)
  await store.setTokenRouterRemovedList([])
  const restored = await server.getApprovedTokenRouterModels()
  assert.equal(restored.length, 1)
})

test("approved model converts to a direct TokenRouter ModelConfig and merges into the gateway catalog", async () => {
  const [model] = await server.getApprovedTokenRouterModels()
  assert.equal(model.id, sample.id)
  assert.equal(model.provider, "Anthropic")
  assert.equal(model.providerId, "tokenrouter")
  assert.equal(model.contextWindow, 1000000)
  assert.equal(model.inputCost, 2.5)
  assert.equal(model.orlonTier, "pro")
  assert.equal(typeof model.apiSdk, "function")
  const sdkModel = model.apiSdk("tr_test")
  assert.equal(sdkModel.modelId, "anthropic/claude-sonnet-5")

  const combined = await gatewayServer.getApprovedGatewayModels()
  assert.ok(combined.some((m) => m.id === sample.id))

  await store.editTokenRouterModel(sample.id, { tier: "off" })
  assert.equal((await server.getApprovedTokenRouterModels()).length, 0)
  const storedAfterOff = await store.readTokenRouterModelState()
  assert.equal(
    storedAfterOff.approved.find((m) => m.id === sample.id)?.tier,
    "off"
  )
})

test("admin proxy wires TokenRouter key, model actions, catalog fetch, and removed-list sync", () => {
  assert.match(route, /handleTokenRouterPlatformKey/)
  assert.match(route, /TOKENROUTER_PLATFORM_KEY_NAME/)
  assert.match(route, /handleGatewayModelAction/)
  assert.match(route, /tokenrouter:/)
  assert.match(route, /TokenRouter/)
  assert.match(route, /fetchTokenRouterCatalog/)
  assert.match(route, /providerName: "TokenRouter"/)
  assert.match(route, /sourceApi: "via TokenRouter"/)
})

test("chat and code routes include tokenrouter: gateway ids", () => {
  assert.match(chatRoute, /model\.startsWith\("tokenrouter:"\)/)
  assert.match(chatRoute, /TOKENROUTER_GATEWAY_META/)
  const codeChatRoute = readFileSync(
    new URL("../app/api/orlon/code-chat/[[...path]]/route.ts", import.meta.url),
    "utf8"
  )
  assert.match(codeChatRoute, /prefix: "tokenrouter:"/)
  assert.match(codeChatRoute, /TOKENROUTER_BASE_URL/)
  assert.match(codeChatRoute, /tokenrouter_unavailable/)
})

test("cleanup temp data dir", () => {
  rmSync(dataDir, { recursive: true, force: true })
})
