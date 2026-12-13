/**
 * GPU Router integration: key resolution, provider mapping, catalog wiring.
 *
 * No network: the ping uses a stubbed fetch, and the live check is opt-in
 * via GPU_ROUTER_LIVE=1 (it spends a few tokens on the real endpoint).
 */
import assert from "node:assert/strict"
import { test } from "node:test"

const {
  GPU_ROUTER_BASE_URL,
  gpuRouterApiKey,
  isGpuRouterConfigured,
  parseGpuRouterCatalog,
  pingGpuRouter,
} = await import("../lib/gpurouter.ts")
const { getProviderForModel } = await import(
  "../lib/openproviders/provider-map.ts"
)
const { openproviders } = await import("../lib/openproviders/index.ts")
const { gpurouterModels } = await import("../lib/models/data/gpurouter.ts")
const { getModelInfo } = await import("../lib/models/index.ts")

test("base URL is the documented Chat Completions endpoint", () => {
  assert.equal(GPU_ROUTER_BASE_URL, "https://gpurouter.io/v1")
})

test("key resolution: explicit > GPU_ROUTER_API_KEY > GPUROUTER_API_KEY", () => {
  const saved = {
    a: process.env.GPU_ROUTER_API_KEY,
    b: process.env.GPUROUTER_API_KEY,
  }
  try {
    delete process.env.GPU_ROUTER_API_KEY
    delete process.env.GPUROUTER_API_KEY
    assert.equal(gpuRouterApiKey(), undefined)
    assert.equal(isGpuRouterConfigured(), false)
    assert.equal(gpuRouterApiKey("  gpu_sk_x  "), "gpu_sk_x")

    process.env.GPUROUTER_API_KEY = "gpu_sk_alt"
    assert.equal(gpuRouterApiKey(), "gpu_sk_alt")
    process.env.GPU_ROUTER_API_KEY = "gpu_sk_main"
    assert.equal(gpuRouterApiKey(), "gpu_sk_main")
    assert.equal(gpuRouterApiKey("gpu_sk_user"), "gpu_sk_user")
    assert.equal(isGpuRouterConfigured(), true)
  } finally {
    if (saved.a === undefined) delete process.env.GPU_ROUTER_API_KEY
    else process.env.GPU_ROUTER_API_KEY = saved.a
    if (saved.b === undefined) delete process.env.GPUROUTER_API_KEY
    else process.env.GPUROUTER_API_KEY = saved.b
  }
})

test("gpurouter: model ids resolve to the gpu-router provider", () => {
  for (const m of gpurouterModels) {
    assert.match(m.id, /^gpurouter:/)
    assert.equal(getProviderForModel(m.id), "gpu-router", m.id)
    assert.equal(m.providerId, "gpu-router")
    assert.equal(m.provider, "GPU Router")
    assert.equal(typeof m.apiSdk, "function", m.id)
  }
})

test("catalog entries build a LanguageModelV1 with the catalog id", () => {
  const first = gpurouterModels[0]
  const model = first.apiSdk("gpu_sk_test")
  assert.equal(model.modelId, "anthropic/claude-sonnet-5")
  assert.match(model.provider, /^gpurouter(\.chat)?$/)
  const o3 = gpurouterModels.find((m) => m.id === "gpurouter:openai/o3-mini")
  assert.equal(o3?.apiSdk("gpu_sk_test").modelId, "openai/o3-mini")
})

test("openproviders() factory routes gpurouter: ids to GPU Router", () => {
  const model = openproviders(
    "gpurouter:openai/gpt-4.1-mini",
    undefined,
    "gpu_sk_test"
  )
  assert.equal(model.modelId, "openai/gpt-4.1-mini")
  assert.match(model.provider, /^gpurouter(\.chat)?$/)
})

test("catalog is registered in the model index", () => {
  assert.ok(gpurouterModels.length >= 8)
  for (const m of gpurouterModels) {
    assert.equal(getModelInfo(m.id)?.id, m.id)
  }
})

test("ping sends Bearer auth to /chat/completions and reads the reply", async () => {
  const realFetch = globalThis.fetch
  let seen
  globalThis.fetch = async (url, init) => {
    seen = { url: String(url), init }
    return new Response(
      JSON.stringify({
        model: "anthropic/claude-sonnet-5",
        choices: [{ message: { content: "ok" } }],
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    )
  }
  try {
    const { text, model } = await pingGpuRouter(
      "anthropic/claude-sonnet-5",
      "gpu_sk_test"
    )
    assert.equal(text, "ok")
    assert.equal(model, "anthropic/claude-sonnet-5")
    assert.match(seen.url, /gpurouter\.io\/v1\/chat\/completions$/)
    assert.equal(
      seen.init.headers.Authorization,
      "Bearer gpu_sk_test"
    )
    const body = JSON.parse(seen.init.body)
    assert.equal(body.model, "anthropic/claude-sonnet-5")
    assert.equal(body.messages[0].role, "user")
  } finally {
    globalThis.fetch = realFetch
  }
})

test("ping without a key fails with a clear, actionable error", async () => {
  const saved = process.env.GPU_ROUTER_API_KEY
  const savedAlt = process.env.GPUROUTER_API_KEY
  delete process.env.GPU_ROUTER_API_KEY
  delete process.env.GPUROUTER_API_KEY
  try {
    await assert.rejects(
      () => pingGpuRouter("anthropic/claude-sonnet-5"),
      /No GPU Router key is set/
    )
  } finally {
    if (saved !== undefined) process.env.GPU_ROUTER_API_KEY = saved
    if (savedAlt !== undefined) process.env.GPUROUTER_API_KEY = savedAlt
  }
})

test("parseGpuRouterCatalog extracts chat models, capabilities, and skips audio/embedding routes", () => {
  const entries = parseGpuRouterCatalog({
    object: "list",
    data: [
      {
        id: "anthropic/claude-sonnet-5",
        context_length: 200000,
        supported_parameters: ["tools", "reasoning"],
      },
      {
        id: "openai/whisper-large-v3",
      },
      {
        id: "baai/bge-m3-embed",
      },
      {
        id: "qwen/qwen3-coder-480b:batch",
      },
      {
        id: "qwen/qwen2.5-vl-72b",
        supported_parameters: ["tools"],
      },
      {
        id: "google/gemini-2.5-flash",
        pricing: { prompt: "0.00000015", completion: "0.0000006" },
      },
    ],
  })
  assert.deepEqual(
    entries.map((e) => e.catalogId),
    [
      "anthropic/claude-sonnet-5",
      "qwen/qwen2.5-vl-72b",
      "google/gemini-2.5-flash",
    ]
  )
  assert.equal(entries[0].tools, true)
  assert.equal(entries[0].reasoning, true)
  assert.equal(entries[0].vision, true)
  assert.equal(entries[1].vision, true)
  assert.equal(entries[2].inputUsd, 0.15)
  assert.equal(entries[2].outputUsd, 0.6)
})

test("live ping (opt-in)", { skip: !process.env.GPU_ROUTER_LIVE }, async () => {
  const { text } = await pingGpuRouter("anthropic/claude-sonnet-5")
  assert.equal(text, "ok")
})
