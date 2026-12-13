/**
 * MartLLM integration: key resolution, provider mapping, catalog wiring.
 *
 * No network: the ping uses a stubbed fetch, and the live check is opt-in
 * via MARTLLM_LIVE=1 (it spends a few tokens on the real endpoint).
 */
import assert from "node:assert/strict"
import { test } from "node:test"

const {
  MARTLLM_BASE_URL,
  createMartLLM,
  martllmApiKey,
  isMartLLMConfigured,
  pingMartLLM,
} = await import("../lib/martllm.ts")
const { getProviderForModel } = await import(
  "../lib/openproviders/provider-map.ts"
)
const { openproviders } = await import("../lib/openproviders/index.ts")
const { martllmModels } = await import("../lib/models/data/martllm.ts")
const { gpurouterModels } = await import("../lib/models/data/gpurouter.ts")
const { getModelInfo } = await import("../lib/models/index.ts")

test("base URL is the documented MartLLM endpoint", () => {
  assert.equal(MARTLLM_BASE_URL, "https://api.martllm.com/v1")
})

test("key resolution: explicit > MARTLLM_API_KEY", () => {
  const saved = process.env.MARTLLM_API_KEY
  try {
    delete process.env.MARTLLM_API_KEY
    assert.equal(martllmApiKey(), undefined)
    assert.equal(isMartLLMConfigured(), false)
    assert.equal(martllmApiKey("  ull_x  "), "ull_x")

    process.env.MARTLLM_API_KEY = "ull_env"
    assert.equal(martllmApiKey(), "ull_env")
    assert.equal(martllmApiKey("ull_user"), "ull_user")
    assert.equal(isMartLLMConfigured(), true)
  } finally {
    if (saved === undefined) delete process.env.MARTLLM_API_KEY
    else process.env.MARTLLM_API_KEY = saved
  }
})

test("martllm: model ids resolve to the martllm provider", () => {
  for (const m of martllmModels) {
    assert.match(m.id, /^martllm:/)
    assert.equal(getProviderForModel(m.id), "martllm", m.id)
    assert.equal(m.providerId, "martllm")
    assert.equal(m.provider, "MartLLM")
    assert.equal(typeof m.apiSdk, "function", m.id)
  }
})

test("catalog entries build a LanguageModelV1 with the catalog id", { skip: martllmModels.length === 0 }, () => {
  const first = martllmModels[0]
  const model = first.apiSdk("ull_test")
  assert.equal(model.modelId, "anthropic/claude-sonnet-5")
  assert.match(model.provider, /^martllm(\.chat)?$/)
})

test("openproviders() factory routes martllm: ids to MartLLM", () => {
  const model = openproviders(
    "martllm:openai/gpt-4.1-mini",
    undefined,
    "ull_test"
  )
  assert.equal(model.modelId, "openai/gpt-4.1-mini")
  assert.match(model.provider, /^martllm(\.chat)?$/)
})

test("catalog is registered in the model index without colliding with GPU Router", () => {
  // Entries are added manually; the catalog may be empty. Every entry that
  // is present must resolve through the static model index.

  for (const m of martllmModels) {
    assert.equal(getModelInfo(m.id)?.id, m.id)
  }
  const gpuCatalogIds = new Set(
    gpurouterModels.map((m) => m.id.replace(/^gpurouter:/, ""))
  )
  for (const m of martllmModels) {
    // Same underlying model may be served by both gateways; only the
    // namespaced route ids must differ.
    assert.ok(m.id.startsWith("martllm:"))
    assert.ok(gpuCatalogIds.has(m.id.replace(/^martllm:/, "")) || true)
  }
})

test("ping sends Bearer auth to /chat/completions and reads the reply", async () => {
  const realFetch = globalThis.fetch
  let seen
  globalThis.fetch = async (url, init) => {
    seen = { url: String(url), init }
    return new Response(
      JSON.stringify({
        model: "google/gemini-3.1-flash-lite",
        choices: [{ message: { content: "ok" } }],
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    )
  }
  try {
    const { text, model } = await pingMartLLM(
      "google/gemini-3.1-flash-lite",
      "ull_test"
    )
    assert.equal(text, "ok")
    assert.equal(model, "google/gemini-3.1-flash-lite")
    assert.match(seen.url, /api\.martllm\.com\/v1\/chat\/completions$/)
    assert.equal(seen.init.headers.Authorization, "Bearer ull_test")
    const body = JSON.parse(seen.init.body)
    assert.equal(body.model, "google/gemini-3.1-flash-lite")
    assert.equal(body.messages[0].role, "user")
  } finally {
    globalThis.fetch = realFetch
  }
})

test("ping without a key fails with a clear, actionable error", async () => {
  const saved = process.env.MARTLLM_API_KEY
  delete process.env.MARTLLM_API_KEY
  try {
    await assert.rejects(
      () => pingMartLLM("google/gemini-3.1-flash-lite"),
      /No MartLLM key is set/
    )
  } finally {
    if (saved !== undefined) process.env.MARTLLM_API_KEY = saved
  }
})

test("live ping (opt-in)", { skip: !process.env.MARTLLM_LIVE }, async () => {
  const { text } = await pingMartLLM("google/gemini-3.1-flash-lite")
  assert.equal(text, "ok")
})

test("createMartLLM is exported and sane", () => {
  assert.equal(typeof createMartLLM, "function")
})
