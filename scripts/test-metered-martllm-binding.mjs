// Run against a fresh `wrangler deploy --dry-run` bundle. No live bindings or provider calls.
import assert from "node:assert/strict"
import { createCipheriv, randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import { test } from "node:test"
import { Miniflare, convertV4MiniflareOptions } from "miniflare"

const upstream = "deepseek/deepseek-v4.1-flash-1214"
const id = `martllm:${upstream}`
const model = { id, catalogId: upstream, name: "DeepSeek", tier: "free", inputUsd: 0.12, outputUsd: 0.6 }
const gpt = { ...model, id: "martllm:openai/gpt-6.2-sol", catalogId: "openai/gpt-6.2-sol", name: "GPT", inputUsd: 2, outputUsd: 10 }
const locked = { ...gpt, id: "martllm:example/over-cap", catalogId: "example/over-cap", outputUsd: 11 }
const backupModel = { ...model, id: "martllm:qwen/qwen-3-8-27b", catalogId: "qwen/qwen-3-8-27b", name: "Qwen", inputUsd: 0.01, outputUsd: 0.02, vision: true }
const messages = [{ role: "user", content: "Reply OK" }]

test("the bundled Worker serves only approved, in-cap MartLLM models through its private binding", async (t) => {
  const bundle = process.argv[2]
  assert.ok(bundle, "Usage: node scripts/test-metered-martllm-binding.mjs /path/to/worker.js")
  const calls = []
  let refuse = false
  const secret = randomBytes(32)
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", secret, iv)
  const ciphertext = Buffer.concat([cipher.update("fixture-dashboard-key"), cipher.final()])
  const encrypted = ["v1", ...[iv, cipher.getAuthTag(), ciphertext].map((value) => value.toString("base64url"))].join(".")
  const mf = new Miniflare(convertV4MiniflareOptions({ workers: [
    {
      name: "caller",
      compatibilityDate: "2026-11-27",
      modules: true,
      script: `export default { fetch(request, env) {
        const {pathname:path,search} = new URL(request.url);
        const dest = path.startsWith('/public/') ? env.PUBLIC : env.METERED;
        return dest.fetch(new Request(new URL(path.replace(/^\\/public/, '') + search, 'https://orlon.org'), request));
      } }`,
      serviceBindings: { PUBLIC: "v3", METERED: { name: "v3", entrypoint: "MeteredDeepSeekChat" } },
    },
    {
      name: "v3",
      compatibilityDate: "2026-11-27",
      compatibilityFlags: ["nodejs_compat", "global_fetch_strictly_public"],
      modules: true,
      script: await readFile(bundle, "utf8"),
      bindings: { ORLON_ADMIN_SECRET: secret.toString("hex"), MARTLLM_API_KEY: "fixture-env-key" },
      d1Databases: { DB: "fixture-db" },
      serviceBindings: { WORKER_SELF_REFERENCE: "v3" },
      outboundService: async (request) => {
        calls.push({ url: request.url, key: request.headers.get("authorization"), body: await request.json() })
        if (refuse) return Response.json({ error: { code: "max_price_exceeded", message: "private fixture data" } }, { status: 400 })
        return new Response('data: {"model":"' + upstream + '","choices":[{"delta":{"content":"OK"},"finish_reason":"stop"}],"usage":{"cost_usd":0.00018}}\n\ndata: [DONE]\n\n', {
          headers: { "Content-Type": "text/event-stream" },
        })
      },
    },
  ] }))
  t.after(() => mf.dispose())
  const db = await mf.getD1Database("DB", "v3")
  await db.exec("CREATE TABLE app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL, version INTEGER NOT NULL, updated_at INTEGER NOT NULL)")
  const store = (key, value) => db.prepare("INSERT OR REPLACE INTO app_state VALUES (?, ?, 1, 0)").bind(key, JSON.stringify(value)).run()
  const get = (path) => mf.dispatchFetch(`http://localhost${path}`)
  const ask = (path = "/completion", fields = {}) => mf.dispatchFetch(`http://localhost${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: upstream, messages, max_tokens: 16, ...fields }),
  })

  assert.equal((await get("/catalog")).status, 404, "unapproved")
  await store("martllm_models", { approved: [model, gpt, locked, backupModel] })
  const catalog = await get("/catalog")
  assert.equal(catalog.status, 200, await catalog.clone().text())
  assert.equal((await catalog.json()).id, id)
  assert.equal((await (await get(`/catalog?selected=${encodeURIComponent(gpt.id)}`)).json()).id, gpt.id)
  assert.equal((await get(`/catalog?selected=${encodeURIComponent(locked.id)}`)).status, 404)
  assert.equal((await get("/public/catalog")).status, 404)
  assert.ok([403, 404].includes((await ask("/public/completion")).status))
  assert.equal((await ask("/completion", { model: "some-other-model" })).status, 404)
  assert.equal((await ask("/completion", { model: locked.catalogId })).status, 404)
  assert.equal(calls.length, 0)

  await store("platform_martllm_key", { encrypted, lastFour: "-key", changedAt: 1 })
  const response = await ask("/completion", { provider: { max_price: { prompt: 500 }, sort: "price" }, models: ["other"] })
  assert.equal(response.status, 200, await response.clone().text())
  assert.match(await response.text(), /"content":"OK".*"cost_usd":0\.00018/)
  assert.deepEqual(calls, [{ url: "https://api.martllm.com/v1/chat/completions", key: "Bearer fixture-dashboard-key", body: {
    model: upstream, models: [upstream, backupModel.catalogId], messages, max_tokens: 16, stream: true, provider: { max_price: { prompt: 2.5, completion: 10 } },
  } }])

  const gptResponse = await ask("/completion", { model: gpt.catalogId, models: [upstream] })
  assert.equal(gptResponse.status, 200)
  await gptResponse.text()
  assert.deepEqual(calls.at(-1).body.models, [gpt.catalogId, backupModel.catalogId, upstream])

  refuse = true
  const refused = await ask()
  assert.equal(refused.status, 400)
  assert.deepEqual(await refused.json(), { code: "max_price_exceeded" })
  await store("martllm_models", { approved: [model], removed: [id] })
  assert.equal((await get("/catalog")).status, 404)
  assert.equal((await ask()).status, 404)
  assert.equal(calls.length, 3, "price refusal and approval removal use the same single MartLLM call")
})
