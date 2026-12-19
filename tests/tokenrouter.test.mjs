/**
 * TokenRouter integration: key resolution, provider mapping, catalog wiring.
 *
 * No network: the ping and catalog calls use a stubbed fetch, and the live
 * check is opt-in via TOKENROUTER_LIVE=1 (it spends a few tokens on the real
 * endpoint).
 */
import assert from "node:assert/strict"
import { test } from "node:test"

const {
  TOKENROUTER_BASE_URL,
  tokenrouterApiKey,
  isTokenRouterConfigured,
  parseTokenRouterCatalog,
  fetchTokenRouterCatalog,
  pingTokenRouter,
  createTokenRouter,
} = await import("../lib/tokenrouter.ts")
const { getProviderForModel } = await import(
  "../lib/openproviders/provider-map.ts"
)
const { openproviders } = await import("../lib/openproviders/index.ts")
const { tokenrouterModels } = await import("../lib/models/data/tokenrouter.ts")
const { getModelInfo } = await import("../lib/models/index.ts")

test("base URL is the documented TokenRouter endpoint", () => {
  assert.equal(TOKENROUTER_BASE_URL, "https://api.tokenrouter.com/v1")
})

test("key resolution: explicit > TOKENROUTER_API_KEY > TOKEN_ROUTER_API_KEY", () => {
  const saved = {
    a: process.env.TOKENROUTER_API_KEY,
    b: process.env.TOKEN_ROUTER_API_KEY,
  }
  try {
    delete process.env.TOKENROUTER_API_KEY
    delete process.env.TOKEN_ROUTER_API_KEY
    assert.equal(tokenrouterApiKey(), undefined)
    assert.equal(isTokenRouterConfigured(), false)
    assert.equal(tokenrouterApiKey("  tr_x  "), "tr_x")

    process.env.TOKEN_ROUTER_API_KEY = "tr_alt"
    assert.equal(tokenrouterApiKey(), "tr_alt")
    process.env.TOKENROUTER_API_KEY = "tr_main"
    assert.equal(tokenrouterApiKey(), "tr_main")
    assert.equal(tokenrouterApiKey("tr_user"), "tr_user")
    assert.equal(isTokenRouterConfigured(), true)
  } finally {
    if (saved.a === undefined) delete process.env.TOKENROUTER_API_KEY
    else process.env.TOKENROUTER_API_KEY = saved.a
    if (saved.b === undefined) delete process.env.TOKEN_ROUTER_API_KEY
    else process.env.TOKEN_ROUTER_API_KEY = saved.b
  }
})

test("tokenrouter: model ids resolve to the tokenrouter provider", () => {
  for (const m of tokenrouterModels) {
    assert.match(m.id, /^tokenrouter:/)
    assert.equal(getProviderForModel(m.id), "tokenrouter", m.id)
    assert.equal(m.providerId, "tokenrouter")
    assert.equal(m.provider, "TokenRouter")
    assert.equal(typeof m.apiSdk, "function", m.id)
  }
  assert.equal(
    getProviderForModel("tokenrouter:openai/gpt-4.1-mini"),
    "tokenrouter"
  )
})

test("openproviders() factory routes tokenrouter: ids to TokenRouter", () => {
  const model = openproviders(
    "tokenrouter:openai/gpt-4.1-mini",
    undefined,
    "tr_test"
  )
  assert.equal(model.modelId, "openai/gpt-4.1-mini")
  assert.match(model.provider, /^tokenrouter(\.chat)?$/)
})

test("catalog is registered in the model index", () => {
  for (const m of tokenrouterModels) {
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
        model: "google/gemini-2.5-flash",
        choices: [{ message: { content: "ok" } }],
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    )
  }
  try {
    const { text, model } = await pingTokenRouter(
      "google/gemini-2.5-flash",
      "tr_test"
    )
    assert.equal(text, "ok")
    assert.equal(model, "google/gemini-2.5-flash")
    assert.match(seen.url, /api\.tokenrouter\.com\/v1\/chat\/completions$/)
    assert.equal(seen.init.headers.Authorization, "Bearer tr_test")
    const body = JSON.parse(seen.init.body)
    assert.equal(body.model, "google/gemini-2.5-flash")
    assert.equal(body.messages[0].role, "user")
  } finally {
    globalThis.fetch = realFetch
  }
})

test("ping without a key fails with a clear, actionable error", async () => {
  const saved = process.env.TOKENROUTER_API_KEY
  const savedAlt = process.env.TOKEN_ROUTER_API_KEY
  delete process.env.TOKENROUTER_API_KEY
  delete process.env.TOKEN_ROUTER_API_KEY
  try {
    await assert.rejects(
      () => pingTokenRouter("google/gemini-2.5-flash"),
      /No TokenRouter key is set/
    )
  } finally {
    if (saved !== undefined) process.env.TOKENROUTER_API_KEY = saved
    if (savedAlt !== undefined) process.env.TOKEN_ROUTER_API_KEY = savedAlt
  }
})

test("parseTokenRouterCatalog extracts chat models, prices, and capabilities and skips non-chat routes", () => {
  const entries = parseTokenRouterCatalog({
    object: "list",
    data: [
      {
        id: "anthropic/claude-sonnet-5",
        display_name: "Claude Sonnet 5",
        type: "chat",
        available: true,
        endpoints: ["/v1/chat/completions"],
        context_length: 200000,
        supported_parameters: ["tools", "reasoning"],
        pricing: { input_usd: 3, output_usd: 15, cache_read_usd: 0.3 },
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
      {
        id: "openai/whisper-large-v3",
        type: "chat",
        available: true,
        endpoints: ["/v1/chat/completions"],
      },
      {
        id: "qwen/qwen3-coder-480b:batch",
        type: "chat",
        available: true,
        endpoints: ["/v1/chat/completions"],
      },
      {
        id: "google/gemini-2.5-flash",
        display_name: "Gemini Flash",
        type: "chat",
        available: true,
        endpoints: ["/v1/chat/completions"],
        pricing: { prompt: "0.00000015", completion: "0.0000006", cache_read: "0.000000015" },
      },
    ],
  })
  assert.deepEqual(
    entries.map((e) => e.catalogId),
    [
      "anthropic/claude-sonnet-5",
      "google/gemini-2.5-flash",
    ]
  )
  const [claude, gemini] = entries
  assert.equal(claude.name, "Claude Sonnet 5")
  assert.equal(claude.context, 200000)
  assert.equal(claude.inputUsd, 3)
  assert.equal(claude.outputUsd, 15)
  assert.equal(claude.cacheReadUsd, 0.3)
  assert.equal(claude.tools, true)
  assert.equal(claude.reasoning, true)
  assert.equal(claude.vision, true)
  assert.equal(gemini.name, "Gemini Flash")
  assert.ok(Math.abs(gemini.inputUsd - 0.15) < 1e-12)
  assert.ok(Math.abs(gemini.outputUsd - 0.6) < 1e-12)
  assert.ok(Math.abs(gemini.cacheReadUsd - 0.015) < 1e-12)
})

test("fetchTokenRouterCatalog requires a key and reports key rejection clearly", async () => {
  const saved = process.env.TOKENROUTER_API_KEY
  const savedAlt = process.env.TOKEN_ROUTER_API_KEY
  delete process.env.TOKENROUTER_API_KEY
  delete process.env.TOKEN_ROUTER_API_KEY
  try {
    await assert.rejects(
      () => fetchTokenRouterCatalog(undefined, { force: true }),
      /No TokenRouter key is set/
    )
  } finally {
    if (saved !== undefined) process.env.TOKENROUTER_API_KEY = saved
    if (savedAlt !== undefined) process.env.TOKEN_ROUTER_API_KEY = savedAlt
  }

  const realFetch = globalThis.fetch
  let seen
  let reject = true
  globalThis.fetch = async (url, init) => {
    seen = { url: String(url), init }
    if (reject) {
      return new Response(
        JSON.stringify({ error: { message: "Invalid key" } }),
        { status: 401 }
      )
    }
    return new Response(
      JSON.stringify({
        data: [
          {
            id: "google/gemini-2.5-flash",
            type: "chat",
            available: true,
            endpoints: ["/v1/chat/completions"],
            pricing: { input_usd: 0.15, output_usd: 0.6 },
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    )
  }
  try {
    await assert.rejects(
      () => fetchTokenRouterCatalog("tr_bad", { force: true }),
      /rejected the API key/
    )
    assert.match(seen.url, /api\.tokenrouter\.com\/v1\/models$/)
    assert.equal(seen.init.headers.Authorization, "Bearer tr_bad")

    reject = false
    const entries = await fetchTokenRouterCatalog("tr_good", { force: true })
    assert.equal(entries.length, 1)
    assert.equal(entries[0].catalogId, "google/gemini-2.5-flash")
  } finally {
    globalThis.fetch = realFetch
  }
})

test("live ping (opt-in)", { skip: !process.env.TOKENROUTER_LIVE }, async () => {
  const { text } = await pingTokenRouter("openai/gpt-4.1-mini")
  assert.equal(text, "ok")
})

test("createTokenRouter is exported and sane", () => {
  assert.equal(typeof createTokenRouter, "function")
})
