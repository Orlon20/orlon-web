import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { createRequire } from "node:module"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const require = createRequire(import.meta.url)
const ts = require("typescript")

// Transpile a TypeScript module from the repo into a temp directory so it can
// be imported without the Next.js bundler. Type-only imports are erased.
// The temp dir sits inside the repo so bare specifiers (@ai-sdk/...) resolve
// against node_modules.
const workDir = mkdtempSync(join(root, ".tmp-model-catalog-test-"))

function loadTs(relativePath, name) {
  const source = readFileSync(join(root, relativePath), "utf8")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const file = join(workDir, `${name}.mjs`)
  writeFileSync(file, outputText)
  return file
}

// catalog.ts imports gpurouterModels via the `@/` alias; point those imports
// at the transpiled copies so the test runs without the Next.js bundler.
function loadCatalog(name) {
  const source = readFileSync(join(root, "lib/orlon/catalog.ts"), "utf8")
    .replaceAll('"./chat-price"', '"./chat-price.mjs"')
    .replaceAll("@/lib/models/data/martllm", "./martllm-lib-data.mjs")
    .replaceAll("@/lib/orlon/provider-label", "./provider-label.mjs")
    .replaceAll("@/lib/models/types", "./model-types.mjs")
    .replaceAll("@/lib/server/background", "./background.mjs")
    .replaceAll("@/lib/admin/gateway-models-server", "./gateway-server.mjs")
    .replaceAll("@/lib/admin/martllm-models-server", "./martllm-server.mjs")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const file = join(workDir, `${name}.mjs`)
  writeFileSync(file, outputText)
  return file
}

const rawUtilsSource = readFileSync(join(root, "lib/model-store/utils.ts"), "utf8")
  .replaceAll("@/lib/orlon/provider-label", "./provider-label.mjs")
const utilsFile = join(workDir, "utils.mjs")
writeFileSync(
  utilsFile,
  ts.transpileModule(rawUtilsSource, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText
)
writeFileSync(
  join(workDir, "prompt-cache.mjs"),
  `export function gatewayCachedFetch(input, init) { return fetch(input, init); }\n`
)
{
  const source = readFileSync(join(root, "lib/martllm.ts"), "utf8")
    .replaceAll("@/lib/orlon/prompt-cache", "./prompt-cache.mjs")
    .replaceAll("@/lib/orlon/chat-price", "./chat-price.mjs")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  writeFileSync(join(workDir, "martllm-lib.mjs"), outputText)
}
loadTs("lib/orlon/provider-label.ts", "provider-label")
loadTs("lib/orlon/chat-price.ts", "chat-price")

{
  const source = readFileSync(join(root, "lib/models/data/martllm.ts"), "utf8")
    .replaceAll("@/lib/martllm", "./martllm-lib.mjs")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  writeFileSync(join(workDir, "martllm-lib-data.mjs"), outputText)
}
writeFileSync(
  join(workDir, "martllm-server.mjs"),
  `export async function getApprovedMartLLMModels() { return []; }\n`
)
writeFileSync(
  join(workDir, "gateway-server.mjs"),
  `export async function getApprovedGatewayModels() { return []; }\n`
)
loadTs("lib/models/types.ts", "model-types")
loadTs("lib/server/background.ts", "background")

// Fixture mirrors the shape of https://api.orlon.org/v1/models (no network).
const upstreamModels = [
  { id: "orlon/auto", name: "Orlon Auto", logo: "orlon", automatic: true, locked: false, tier: "free", guestAllowed: true },
  { id: "google/gemini-free", name: "Gemini Free", logo: "google", locked: false, tier: "free", free: true, guestAllowed: true },
  { id: "openai/gpt-pro", name: "GPT Pro", logo: "openai", locked: true, tier: "pro", guestAllowed: false },
  { id: "qwen/qwen3.8-27b", name: "Qwen 3.8", logo: "qwen", locked: true, tier: "pro", guestAllowed: false },
  { id: "anthropic/claude-plus", name: "Claude Plus", logo: "anthropic", locked: false, tier: "plus", guestAllowed: false },
  { id: "mistral/small", name: "Mistral Small", logo: "mistral", locked: false, tier: "free", guestAllowed: true },
]

let server
let catalogFile
let getOrlonModels
let filterAndSortModels
let groupModelsByProvider
let GUEST_VIEWER

before(async () => {
  server = createServer((req, res) => {
    if (req.url === "/v1/models") {
      res.writeHead(200, { "content-type": "application/json" })
      res.end(JSON.stringify({ models: upstreamModels }))
      return
    }
    res.writeHead(404).end()
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  process.env.ORLON_API_BASE_URL = `http://127.0.0.1:${server.address().port}`
  catalogFile = loadCatalog("catalog")
  const catalog = await import(pathToFileURL(catalogFile).href)
  getOrlonModels = catalog.getOrlonModels
  GUEST_VIEWER = { token: null, key: "guest" }
  const utils = await import(pathToFileURL(utilsFile).href)
  filterAndSortModels = utils.filterAndSortModels
  groupModelsByProvider = utils.groupModelsByProvider
})

after(() => {
  server?.close()
  rmSync(workDir, { recursive: true, force: true })
})

const notHidden = () => false

test("MartLLM Chat price rails include the boundary and reject missing and over-cap prices", async () => {
  const { withinChatPrice } = await import(pathToFileURL(join(workDir, "chat-price.mjs")).href)
  assert.equal(withinChatPrice(2.5, 10), true)
  for (const [input, output] of [[8, 40], [2.51, 10], [2, 10.01], [undefined, 1], [1, 0]]) {
    assert.equal(withinChatPrice(input, output), false)
  }
})

test("catalog keeps every upstream model, including locked ones", async () => {
  const result = await getOrlonModels(true, GUEST_VIEWER)
  const upstream = result.models.filter(
    (m) =>
      !m.id.startsWith("gpurouter:") &&
      !m.id.startsWith("martllm:") &&
      !m.id.startsWith("tokenrouter:")
  )
  assert.equal(upstream.length, upstreamModels.length)
  assert.deepEqual(
    upstream.map((m) => m.id).sort(),
    upstreamModels.map((m) => m.id).sort()
  )
})

test("locked upstream models stay visible but inaccessible", async () => {
  const result = await getOrlonModels(true, { token: "user-token", key: "user:plus" })
  const byId = Object.fromEntries(result.models.map((m) => [m.id, m]))
  assert.equal(byId["openai/gpt-pro"].accessible, false)
  assert.equal(byId["qwen/qwen3.8-27b"].accessible, false)
  assert.equal(byId["anthropic/claude-plus"].accessible, true)
  assert.equal(byId["orlon/auto"].accessible, true)
})

test("guests may use only Orlon Auto and guest-allowed models", async () => {
  const result = await getOrlonModels(true, GUEST_VIEWER)
  const byId = Object.fromEntries(result.models.map((m) => [m.id, m]))
  assert.equal(byId["orlon/auto"].accessible, true)
  assert.equal(byId["google/gemini-free"].accessible, true)
  assert.equal(byId["anthropic/claude-plus"].accessible, false)
  assert.equal(byId["anthropic/claude-plus"].requiresAccount, true)
  assert.equal(byId["openai/gpt-pro"].accessible, false)
})

test("public catalog does not inject un-curated local GPU Router models", async () => {
  const result = await getOrlonModels(true, { token: "user-token", key: "merged:pro" })
  const ids = result.models.map((m) => m.id)
  assert.equal(ids.some((id) => id.startsWith("gpurouter:")), false)
  assert.equal(ids.some((id) => id.startsWith("tokenrouter:")), false)
  for (const model of upstreamModels) {
    assert.ok(ids.includes(model.id), `upstream model kept: ${model.id}`)
  }
  assert.equal(new Set(ids).size, ids.length, "no duplicate ids")
})

test("company label resolves underlying AI company instead of router vendor", async () => {
  const { cleanModelDisplayName, companyLabelForModel } = await import(
    `${pathToFileURL(join(workDir, "provider-label.mjs")).href}`
  )
  assert.equal(
    companyLabelForModel({ id: "gpurouter:anthropic/claude-sonnet-5", provider: "GPU Router" }),
    "Anthropic"
  )
  assert.equal(
    companyLabelForModel({ id: "martllm:openai/gpt-6.2-sol", provider: "MartLLM" }),
    "OpenAI"
  )
  assert.equal(
    companyLabelForModel({ id: "tokenrouter:anthropic/claude-sonnet-5", provider: "TokenRouter" }),
    "Anthropic"
  )
  assert.equal(cleanModelDisplayName("Claude Sonnet 5 (GPU Router)"), "Claude Sonnet 5")
})

test("favorites never hide non-favorited models", async () => {
  const { models } = await getOrlonModels(true, GUEST_VIEWER)
  const result = filterAndSortModels(models, ["mistral/small"], "", notHidden)
  assert.equal(result.length, models.length)
})

test("favorites sort after automatic model but before the rest", async () => {
  const { models } = await getOrlonModels(true, GUEST_VIEWER)
  const result = filterAndSortModels(
    models,
    ["mistral/small", "openai/gpt-pro"],
    "",
    notHidden
  )
  const ids = result.map((m) => m.id)
  assert.equal(ids[0], "orlon/auto")
  assert.equal(ids[1], "mistral/small")
  assert.equal(ids[2], "openai/gpt-pro")
})

test("unknown favorite ids are ignored", async () => {
  const { models } = await getOrlonModels(true, GUEST_VIEWER)
  const result = filterAndSortModels(models, ["does/not-exist"], "", notHidden)
  assert.equal(result.length, models.length)
})

test("hidden model preferences remove only the hidden models", async () => {
  const { models } = await getOrlonModels(true, GUEST_VIEWER)
  const hidden = new Set(["qwen/qwen3.8-27b", "mistral/small"])
  const result = filterAndSortModels(models, [], "", (id) => hidden.has(id))
  assert.equal(result.length, models.length - 2)
  assert.equal(result.some((m) => hidden.has(m.id)), false)
})

test("search matches name, provider and id, case-insensitively", async () => {
  const { models } = await getOrlonModels(true, GUEST_VIEWER)
  const upstreamOnly = models.filter(
    (m) =>
      !m.id.startsWith("gpurouter:") &&
      !m.id.startsWith("martllm:") &&
      !m.id.startsWith("tokenrouter:")
  )
  assert.deepEqual(
    filterAndSortModels(upstreamOnly, [], "GEMINI", notHidden).map((m) => m.id),
    ["google/gemini-free"]
  )
  assert.deepEqual(
    filterAndSortModels(upstreamOnly, [], "anthropic", notHidden).map((m) => m.id),
    ["anthropic/claude-plus"]
  )
  assert.deepEqual(
    filterAndSortModels(upstreamOnly, [], "qwen3.8", notHidden).map((m) => m.id),
    ["qwen/qwen3.8-27b"]
  )
})

test("promotional models get a leading Promotions group and are omitted from provider groups", async () => {
  const { models } = await getOrlonModels(true, GUEST_VIEWER)
  for (const model of models) model.promo = undefined
  const withPromo = models.map((model, index) =>
    index === 1 ? { ...model, promo: { name: "Launch promo", limit: 20, windowHours: 24 } } : model
  )
  const promoModel = withPromo[1]
  const groups = groupModelsByProvider(withPromo)
  assert.equal(groups[0].provider, "Promotions")
  assert.deepEqual(groups[0].models.map((m) => m.id), [promoModel.id])
  for (const group of groups.slice(1)) {
    assert.equal(group.models.some((m) => m.id === promoModel.id), false)
  }
  assert.deepEqual(
    filterAndSortModels(withPromo, [], "promo", notHidden).map((m) => m.id),
    [promoModel.id]
  )
  assert.equal(
    groupModelsByProvider(withPromo.filter((m) => !m.promo)).some((g) => g.provider === "Promotions"),
    false
  )
})

test("an empty upstream response is reported as an error, not a successful empty list", async () => {
  // The client must see an error state rather than silently showing no models.
  const emptyServer = createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" })
    res.end(JSON.stringify({ models: [] }))
  })
  await new Promise((resolve) => emptyServer.listen(0, "127.0.0.1", resolve))
  const emptyFile = loadCatalog("catalog-empty")
  process.env.ORLON_API_BASE_URL = `http://127.0.0.1:${emptyServer.address().port}`
  const emptyCatalog = await import(`${pathToFileURL(emptyFile).href}?empty`)
  await getOrlonModels(true, { token: null, key: "empty" })
  try {
    const emptyRes = await emptyCatalog.getOrlonModels(true, { token: null, key: "empty" })
    assert.equal(emptyRes.models.length, 0)
    assert.equal(emptyRes.stale, false)
    assert.match(emptyRes.error ?? "", /empty model catalog/)
  } finally {
    emptyServer.close()
  }
})

test("provider labels sanitize gateway router strings and slugify makers", async () => {
  const {
    canonicalModelKey,
    companySlugForId,
    sanitizePublicDescription,
  } = await import(`${pathToFileURL(join(workDir, "provider-label.mjs")).href}`)

  assert.equal(canonicalModelKey("martllm:openai/gpt-6.2-sol"), "openai/gpt-6.2-sol")
  assert.equal(canonicalModelKey("gpurouter:openai/gpt-6.2-sol"), "openai/gpt-6.2-sol")
  assert.equal(canonicalModelKey("tokenrouter:openai/gpt-6.2-sol"), "openai/gpt-6.2-sol")
  assert.equal(companySlugForId(null, "martllm:openai/gpt-6.2-sol"), "openai")
  assert.equal(companySlugForId("gpurouter", "gpurouter:anthropic/claude-sonnet-5"), "anthropic")
  assert.equal(companySlugForId("tokenrouter", "tokenrouter:anthropic/claude-sonnet-5"), "anthropic")
  assert.equal(
    sanitizePublicDescription("GPT-6.2 Sol via GPU Router — flagship reasoning"),
    "GPT-6.2 Sol — flagship reasoning"
  )
  assert.equal(
    sanitizePublicDescription("Very fast answers, served by Groq"),
    "Very fast answers"
  )
})
