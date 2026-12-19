/**
 * MartLLM integration: key resolution, provider mapping, catalog wiring.
 *
 * No network: the ping uses a stubbed fetch, and the live check is opt-in
 * via MARTLLM_LIVE=1 (it spends a few tokens on the real endpoint).
 */
import assert from "node:assert/strict"
import { test } from "node:test"
import { withMartLLMMaxPrice } from "../lib/orlon/chat-price.ts"

test("MartLLM caps cannot be raised by callers and apply to all fallback models", (t) => {
  const previous = process.env.MARTLLM_CHAT_MAX_PRICE
  t.after(() => {
    if (previous === undefined) delete process.env.MARTLLM_CHAT_MAX_PRICE
    else process.env.MARTLLM_CHAT_MAX_PRICE = previous
  })
  process.env.MARTLLM_CHAT_MAX_PRICE = JSON.stringify({
    tiers: { free: { prompt: 1, completion: 5 } },
    models: { fast: { prompt: 0.25, completion: 8 }, backup: { completion: 2 } },
  })
  assert.deepEqual(withMartLLMMaxPrice({ model: "fast", models: ["backup"], provider: {
    sort: "price", max_price: { prompt: 500, completion: 1 },
  } }, "free").provider, { sort: "price", max_price: { prompt: 0.25, completion: 1 } })
  assert.deepEqual(withMartLLMMaxPrice({ model: "fast", models: ["backup"] }, "free").provider.max_price,
    { prompt: 0.25, completion: 2 })
  process.env.MARTLLM_CHAT_MAX_PRICE = "malformed"
  assert.deepEqual(withMartLLMMaxPrice({ model: "fast" }).provider.max_price, { prompt: 2.5, completion: 10 })
})

const {
  MARTLLM_BASE_URL,
  createMartLLM,
  martllmApiKey,
  isMartLLMConfigured,
  pingMartLLM,
  parseMartLLMCatalog,
  fetchMartLLMCatalog,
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
  assert.ok(martllmModels.length > 0, "the static MartLLM catalog must not be empty")
  for (const m of martllmModels) {
    assert.match(m.id, /^martllm:/)
    assert.equal(getProviderForModel(m.id), "martllm", m.id)
    assert.equal(m.providerId, "martllm")
    assert.equal(m.provider, "MartLLM")
    assert.equal(typeof m.apiSdk, "function", m.id)
  }
})

test("catalog entries build a LanguageModelV1 with the catalog id", () => {
  assert.ok(martllmModels.length > 0, "the static MartLLM catalog must not be empty")
  const first = martllmModels[0]
  const model = first.apiSdk("ull_test")
  assert.equal(model.modelId, first.id.replace(/^martllm:/, ""))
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

  assert.ok(martllmModels.length > 0, "the static MartLLM catalog must not be empty")
  assert.ok(gpurouterModels.length > 0, "the static GPU Router catalog must not be empty")
  for (const m of martllmModels) {
    assert.equal(getModelInfo(m.id)?.id, m.id)
  }
  const gpuIds = new Set(gpurouterModels.map((m) => m.id))
  const gpuCatalogIds = new Set(
    gpurouterModels.map((m) => m.id.replace(/^gpurouter:/, ""))
  )
  for (const m of martllmModels) {
    // Same underlying model may be served by both gateways; only the
    // namespaced route ids must differ, and both entries must resolve to
    // their own provider when an overlap exists.
    const catalogId = m.id.replace(/^martllm:/, "")
    assert.ok(m.id.startsWith("martllm:"))
    assert.ok(!gpuIds.has(m.id), "namespaced ids must not collide")
    if (gpuCatalogIds.has(catalogId)) {
      assert.equal(getProviderForModel(m.id), "martllm")
      assert.equal(getProviderForModel(`gpurouter:${catalogId}`), "gpu-router")
    }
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

test("parseMartLLMCatalog keeps available chat models with list prices", () => {
  const entries = parseMartLLMCatalog({
    data: [
      {
        id: "anthropic/claude-sonnet-5",
        display_name: "Claude Sonnet 5",
        type: "chat",
        available: true,
        endpoints: ["/v1/chat/completions", "/v1/messages"],
        context_length: 1000000,
        supports_reasoning: true,
        supports_tools: true,
        architecture: { input_modalities: ["text", "image"] },
        pricing: {
          input_usd: 0.4,
          output_usd: 2.0,
          list_input_usd: 3,
          list_output_usd: 15,
          unit: "1M tokens",
        },
      },
      {
        id: "openai/gpt-offline",
        type: "chat",
        available: false,
        endpoints: ["/v1/chat/completions"],
      },
      {
        id: "some/embedder",
        type: "embedding",
        available: true,
        endpoints: ["/v1/embeddings"],
      },
      {
        id: "x-ai/grok-no-chat",
        type: "chat",
        available: true,
        endpoints: ["/v1/responses"],
      },
    ],
  })
  assert.equal(entries.length, 1)
  const [e] = entries
  assert.equal(e.catalogId, "anthropic/claude-sonnet-5")
  assert.equal(e.name, "Claude Sonnet 5")
  assert.equal(e.context, 1000000)
  assert.equal(e.inputUsd, 3)
  assert.equal(e.outputUsd, 15)
  // No published cached price: cached tokens stay at the input price rather than guessing one.
  assert.equal(e.cacheReadUsd, undefined)
  assert.equal(e.vision, true)
  assert.equal(e.reasoning, true)
  assert.equal(e.tools, true)
})

test("parseMartLLMCatalog prices cached input in the same terms as the input it bills", () => {
  const [e] = parseMartLLMCatalog({
    data: [
      {
        id: "deepseek/deepseek-v4.1-flash",
        type: "chat",
        available: true,
        endpoints: ["/v1/chat/completions"],
        pricing: { input_usd: 0.004, cache_read_usd: 0.0001, list_input_usd: 0.3, output_usd: 0.014 },
      },
    ],
  })
  assert.equal(e.inputUsd, 0.3)
  // MartLLM's offer charges cached tokens 2.5% of input; the same share of the list price is billed.
  assert.ok(Math.abs(e.cacheReadUsd - 0.0075) < 1e-12)
})

test("fetchMartLLMCatalog reads GET /v1/models without requiring a key", async () => {
  const realFetch = globalThis.fetch
  let seen
  globalThis.fetch = async (url, init) => {
    seen = { url: String(url), init }
    return new Response(
      JSON.stringify({
        data: [
          {
            id: "google/gemini-flash",
            display_name: "Gemini Flash",
            type: "chat",
            available: true,
            endpoints: ["/v1/chat/completions"],
            context_length: 1048576,
            pricing: { input_usd: 0.1, output_usd: 0.4, unit: "1M tokens" },
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    )
  }
  try {
    const entries = await fetchMartLLMCatalog(undefined, { force: true })
    assert.equal(entries.length, 1)
    assert.equal(entries[0].catalogId, "google/gemini-flash")
    assert.match(seen.url, /api\.martllm\.com\/v1\/models$/)
  } finally {
    globalThis.fetch = realFetch
  }
})
