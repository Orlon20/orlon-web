/**
 * Gateway behavior for approved TokenRouter models in Orlon Code:
 *  - code-models resolves the dashboard-saved key and still serves approved
 *    rows when the live catalog is unreachable
 *  - code-chat forwards the approved catalog id without unsupported
 *    prompt-cache fields, and maps upstream failures to desktop-safe codes
 *
 * Storage is redirected to a temp dir via ORLON_ADMIN_DATA_DIR. No network:
 * fetch is stubbed.
 */
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"

const dataDir = mkdtempSync(path.join(tmpdir(), "orlon-code-gateway-"))
process.env.ORLON_ADMIN_DATA_DIR = dataDir
process.env.ORLON_ADMIN_SECRET = "test-admin-secret-for-code-gateway"
process.env.TOKENROUTER_API_KEY = "tr_env_key_should_not_win_0000"

const keyStore = await import("../lib/admin/tokenrouter-key-store.ts")
const modelStore = await import("../lib/admin/tokenrouter-model-store.ts")
const { POST } = await import("../app/api/orlon/code-chat/[[...path]]/route.ts")
const { GET: getCodeModels } = await import("../app/api/orlon/code-models/route.ts")

const DASHBOARD_KEY = "tr_dashboard_key_for_code_gateway_1234"
const MODEL_ID = "tokenrouter:deepseek/deepseek-v4.1-flash-1214-free"
const CATALOG_ID = "deepseek/deepseek-v4.1-flash-1214-free"
const SESSION_TOKEN = "fixture-code-gateway-session-token"

await keyStore.saveTokenRouterKey(DASHBOARD_KEY)
await modelStore.approveTokenRouterModel({
  id: MODEL_ID,
  catalogId: CATALOG_ID,
  name: "Deepseek V4.1 Flash 1214",
  tier: "free",
  unlimited: true,
  vision: false,
  reasoning: true,
  tools: true,
})

const authMe = () =>
  Response.json({
    user: { username: "TestAccount", verified: true, plan: "free" },
  })

function chatRequest(body) {
  return new Request(
    "https://orlon.local/api/orlon/code-chat/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${SESSION_TOKEN}`,
        "Content-Type": "application/json",
        "CF-Connecting-IP": "192.0.2.7",
        "X-Session-Id": "session-affinity-1",
      },
      body: JSON.stringify(body),
    }
  )
}

test("code-chat uses the dashboard key and strips unsupported prompt-cache fields", async (t) => {
  const calls = []
  t.mock.method(globalThis, "fetch", async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url)
    calls.push({ url, init })
    if (url.pathname === "/v1/auth/me") return authMe()
    if (
      url.hostname === "api.tokenrouter.com" &&
      url.pathname === "/v1/chat/completions"
    ) {
      return new Response(
        'data: {"id":"x","choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n',
        {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        }
      )
    }
    throw new Error(`unexpected fetch ${url.href}`)
  })

  const messages = [{ role: "user", content: "hello" }]
  const tools = [
    { type: "function", function: { name: "read", parameters: { type: "object" } } },
  ]
  const response = await POST(
    chatRequest({
      model: MODEL_ID,
      messages,
      tools,
      stream: true,
      stream_options: { include_usage: true },
      max_tokens: 1024,
      reasoning_effort: "medium",
      prompt_cache_key: "session-123",
      prompt_cache_retention: "24h",
      prompt_cache_options: { ttl: "1h" },
    }),
    { params: Promise.resolve({ path: ["chat", "completions"] }) }
  )

  assert.equal(response.status, 200)
  assert.equal(response.headers.get("content-type"), "text/event-stream")
  assert.match(await response.text(), /"ok"/)

  const upstream = calls.find(
    (call) => call.url.hostname === "api.tokenrouter.com"
  )
  assert.ok(upstream, "TokenRouter chat endpoint was called")
  assert.equal(upstream.init.headers.Authorization, `Bearer ${DASHBOARD_KEY}`)
  assert.equal(upstream.init.headers["X-Session-Affinity"], "session-affinity-1")

  const forwarded = JSON.parse(upstream.init.body)
  assert.equal(forwarded.model, CATALOG_ID)
  assert.deepEqual(forwarded.messages, messages)
  assert.deepEqual(forwarded.tools, tools)
  assert.equal(forwarded.stream, true)
  assert.deepEqual(forwarded.stream_options, { include_usage: true })
  assert.equal(forwarded.max_tokens, 1024)
  assert.equal(forwarded.reasoning_effort, "medium")
  assert.equal("prompt_cache_key" in forwarded, false)
  assert.equal("prompt_cache_retention" in forwarded, false)
  assert.equal("prompt_cache_options" in forwarded, false)
})

test("code-chat maps upstream failures to desktop-safe codes without provider text", async (t) => {
  let nextUpstream
  t.mock.method(globalThis, "fetch", async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url)
    if (url.pathname === "/v1/auth/me") return authMe()
    if (url.hostname === "api.tokenrouter.com") return nextUpstream()
    throw new Error(`unexpected fetch ${url.href}`)
  })

  const callWith = async (status, body, headers = {}) => {
    nextUpstream = () =>
      new Response(typeof body === "string" ? body : JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", ...headers },
      })
    const response = await POST(
      chatRequest({
        model: MODEL_ID,
        messages: [{ role: "user", content: "hello" }],
        stream: true,
      }),
      { params: Promise.resolve({ path: ["chat", "completions"] }) }
    )
    return { response, body: await response.json() }
  }

  const unsupported = await callWith(400, {
    error: {
      message: "Unsupported parameter(s): prompt_cache_key",
      type: "invalid_request_error",
    },
  })
  assert.equal(unsupported.response.status, 400)
  assert.equal(unsupported.body.error.code, "invalid_request")
  assert.equal(unsupported.body.error.type, "orlon_error")
  assert.doesNotMatch(unsupported.body.error.message, /prompt_cache_key/)

  const context = await callWith(400, {
    error: { message: "This model's maximum context length is 65536 tokens." },
  })
  assert.equal(context.response.status, 400)
  assert.equal(context.body.error.code, "context_length_exceeded")

  const auth = await callWith(401, { error: { message: "bad key sk-secret-123" } })
  assert.equal(auth.response.status, 502)
  assert.equal(auth.body.error.code, "upstream_auth")
  assert.doesNotMatch(auth.body.error.message, /sk-secret/)

  const credits = await callWith(402, { error: { message: "Insufficient balance" } })
  assert.equal(credits.response.status, 502)
  assert.equal(credits.body.error.code, "upstream_credits")

  const missing = await callWith(404, { error: { message: "model not found" } })
  assert.equal(missing.response.status, 404)
  assert.equal(missing.body.error.code, "model_not_allowed")

  const busy = await callWith(
    429,
    { error: { message: "rate limit exceeded" } },
    { "Retry-After": "4" }
  )
  assert.equal(busy.response.status, 429)
  assert.equal(busy.body.error.code, "upstream_busy")
  assert.equal(busy.response.headers.get("retry-after"), "4")

  const unavailable = await callWith(503, { error: { message: "upstream down" } })
  assert.equal(unavailable.response.status, 503)
  assert.equal(unavailable.body.error.code, "provider_unavailable")

  const broke = await callWith(500, { error: { message: "upstream crashed" } })
  assert.equal(broke.response.status, 502)
  assert.equal(broke.body.error.code, "upstream")

  const large = await callWith(413, { error: { message: "too large" } })
  assert.equal(large.response.status, 413)
  assert.equal(large.body.error.code, "request_too_large")
})

test("code-models resolves the dashboard key and keeps approved rows when the catalog fails", async (t) => {
  const tokenRouterCalls = []
  t.mock.method(globalThis, "fetch", async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url)
    if (url.pathname === "/v1/code/models") return Response.json({ data: [] })
    if (url.pathname === "/v1/auth/me") return Response.json({ user: { plan: "free" } })
    if (url.hostname === "api.tokenrouter.com" && url.pathname === "/v1/models") {
      tokenRouterCalls.push(init)
      return Response.json({ error: { message: "rejected" } }, { status: 401 })
    }
    throw new Error(`unexpected fetch ${url.href}`)
  })

  const response = await getCodeModels(
    new Request("https://orlon.local/api/orlon/code-models", {
      headers: { Authorization: `Bearer ${SESSION_TOKEN}` },
    })
  )
  const body = await response.json()
  assert.equal(response.status, 200)
  const row = body.data.find((m) => m.id === MODEL_ID)
  assert.ok(row, "approved row is served even when the live catalog fails")
  assert.equal(row.unlimited, true)
  assert.equal(row.capabilities.reasoning, true)
  assert.equal(tokenRouterCalls.length, 1)
  assert.equal(
    tokenRouterCalls[0].headers.Authorization,
    `Bearer ${DASHBOARD_KEY}`
  )
})

test("code-models enriches approved TokenRouter rows from the live catalog", async (t) => {
  t.mock.method(globalThis, "fetch", async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url)
    if (url.pathname === "/v1/code/models") return Response.json({ data: [] })
    if (url.pathname === "/v1/auth/me") return Response.json({ user: { plan: "free" } })
    if (url.hostname === "api.tokenrouter.com" && url.pathname === "/v1/models") {
      assert.equal(init.headers.Authorization, `Bearer ${DASHBOARD_KEY}`)
      return Response.json({
        data: [
          {
            id: CATALOG_ID,
            name: "DeepSeek V4.1 Flash 1214",
            context_length: 1048576,
            pricing: { prompt: 0, completion: 0 },
          },
        ],
      })
    }
    throw new Error(`unexpected fetch ${url.href}`)
  })

  const response = await getCodeModels(
    new Request("https://orlon.local/api/orlon/code-models?refresh=1", {
      headers: { Authorization: `Bearer ${SESSION_TOKEN}` },
    })
  )
  const body = await response.json()
  assert.equal(response.status, 200)
  const row = body.data.find((m) => m.id === MODEL_ID)
  assert.ok(row)
  assert.equal(row.context_length, 1048576)
  assert.equal(row.inputUsd, 0)
})

test("cleanup temp data dir", () => {
  delete process.env.TOKENROUTER_API_KEY
  rmSync(dataDir, { recursive: true, force: true })
})
