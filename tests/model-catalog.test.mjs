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
    .replaceAll("@/lib/models/data/gpurouter", "./gpurouter-lib-data.mjs")
    .replaceAll("@/lib/models/data/martllm", "./martllm-lib-data.mjs")
    .replaceAll("@/lib/models/types", "./model-types.mjs")
    .replaceAll("@/lib/server/background", "./background.mjs")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const file = join(workDir, `${name}.mjs`)
  writeFileSync(file, outputText)
  return file
}

const utilsFile = loadTs("lib/model-store/utils.ts", "utils")
const gpurouterLibFile = loadTs("lib/gpurouter.ts", "gpurouter-lib")
const martllmLibFile = loadTs("lib/martllm.ts", "martllm-lib")

// gpurouter.ts (the data file) imports createGpuRouter from "@/lib/gpurouter".
{
  const source = readFileSync(join(root, "lib/models/data/gpurouter.ts"), "utf8")
    .replaceAll("@/lib/gpurouter", "./gpurouter-lib.mjs")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  writeFileSync(join(workDir, "gpurouter-lib-data.mjs"), outputText)
}
{
  const source = readFileSync(join(root, "lib/models/data/martllm.ts"), "utf8")
    .replaceAll("@/lib/martllm", "./martllm-lib.mjs")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  writeFileSync(join(workDir, "martllm-lib-data.mjs"), outputText)
}
loadTs("lib/models/types.ts", "model-types")
loadTs("lib/server/background.ts", "background")

// Fixture mirrors the shape of https://api.orlon.org/v1/models (no network).
const upstreamModels = [
  { id: "orlon/auto", name: "Orlon Auto", logo: "orlon", automatic: true, locked: false, tier: "free", guestAllowed: true },
  { id: "google/gemini-free", name: "Gemini Free", logo: "google", locked: false, tier: "free", free: true, guestAllowed: true },
  { id: "openai/gpt-pro", name: "GPT Pro", logo: "openai", locked: true, tier: "pro", guestAllowed: false },
  { id: "qwen/qwen3.8-27b", name: "Qwen 3.8", logo: "qwen", locked: true, tier: "go", guestAllowed: false },
  { id: "anthropic/claude-plus", name: "Claude Plus", logo: "anthropic", locked: false, tier: "plus", guestAllowed: false },
  { id: "mistral/small", name: "Mistral Small", logo: "mistral", locked: false, tier: "free", guestAllowed: true },
]

let server
let catalogFile
let getOrlonModels
let filterAndSortModels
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
  filterAndSortModels = (await import(pathToFileURL(utilsFile).href)).filterAndSortModels
})

after(() => {
  server?.close()
  rmSync(workDir, { recursive: true, force: true })
})

const notHidden = () => false

test("catalog keeps every upstream model, including locked ones", async () => {
  const result = await getOrlonModels(true, GUEST_VIEWER)
  const upstream = result.models.filter((m) => !m.id.startsWith("gpurouter:") && !m.id.startsWith("martllm:"))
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

test("GPU Router models are appended additively, never replacing upstream models", async () => {
  const { gpurouterModels } = await import("../lib/models/data/gpurouter.ts")
  const result = await getOrlonModels(true, { token: "user-token", key: "merged:user" })
  const ids = result.models.map((m) => m.id)
  const gpuIds = ids.filter((id) => id.startsWith("gpurouter:"))
  assert.equal(gpuIds.length, gpurouterModels.length, "all local GPU Router models ride along")
  for (const model of upstreamModels) {
    assert.ok(ids.includes(model.id), `upstream model kept: ${model.id}`)
  }
  assert.equal(new Set(ids).size, ids.length, "no duplicate ids")
})

test("GPU Router models are locked for guests and open for signed-in users", async () => {
  const guest = await getOrlonModels(true, GUEST_VIEWER)
  const guestGpu = guest.models.filter((m) => m.id.startsWith("gpurouter:"))
  assert.ok(guestGpu.length > 0)
  for (const m of guestGpu) {
    assert.equal(m.accessible, false, m.id)
    assert.equal(m.requiresAccount, true, m.id)
    assert.equal(m.providerId, "gpu-router")
    assert.equal(m.provider, "GPU Router")
    assert.equal(typeof m.apiSdk, "function", m.id)
  }

  const signedIn = await getOrlonModels(true, { token: "user-token", key: "merged:user2" })
  const userGpu = signedIn.models.filter((m) => m.id.startsWith("gpurouter:"))
  assert.equal(userGpu.length, guestGpu.length)
  for (const m of userGpu) {
    assert.equal(m.accessible, true, m.id)
    assert.equal(m.requiresAccount, false, m.id)
  }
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
  const upstreamOnly = models.filter((m) => !m.id.startsWith("gpurouter:") && !m.id.startsWith("martllm:"))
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
  // GPU Router rides along too: searching its provider finds its models.
  const gpu = filterAndSortModels(models, [], "GPU Router", notHidden)
  assert.ok(gpu.length > 0 && gpu.every((m) => m.id.startsWith("gpurouter:")))
})

test("MartLLM models ride along like GPU Router models", async () => {
  const { martllmModels } = await import("../lib/models/data/martllm.ts")
  const guest = await getOrlonModels(true, GUEST_VIEWER)
  const guestMart = guest.models.filter((m) => m.id.startsWith("martllm:"))
  assert.equal(guestMart.length, martllmModels.length)
  for (const m of guestMart) {
    assert.equal(m.accessible, false, m.id)
    assert.equal(m.requiresAccount, true, m.id)
    assert.equal(m.providerId, "martllm")
    assert.equal(m.provider, "MartLLM")
    assert.equal(typeof m.apiSdk, "function", m.id)
  }
  const found = filterAndSortModels(guest.models, [], "via MartLLM", notHidden)
  // provider label search should surface MartLLM routes
  const byProvider = filterAndSortModels(guest.models, [], "MartLLM", notHidden)
  assert.ok(byProvider.length > 0 && byProvider.every((m) => m.id.startsWith("martllm:")))
})

test("an empty upstream response is reported as an error, not a successful empty list", async () => {
  // The client must see an error state rather than silently showing no models.
  // The local GPU Router models still ride along so the selector is not empty.
  const emptyServer = createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" })
    res.end(JSON.stringify({ models: [] }))
  })
  await new Promise((resolve) => emptyServer.listen(0, "127.0.0.1", resolve))
  const emptyFile = loadCatalog("catalog-empty")
  process.env.ORLON_API_BASE_URL = `http://127.0.0.1:${emptyServer.address().port}`
  const emptyCatalog = await import(`${pathToFileURL(emptyFile).href}?empty`)
  try {
    const result = await emptyCatalog.getOrlonModels(true, { token: null, key: "empty" })
    assert.ok(result.models.length > 0, "GPU Router models still ride along")
    assert.ok(result.models.every((m) => m.id.startsWith("gpurouter:") || m.id.startsWith("martllm:")))
    assert.equal(result.stale, false)
    assert.match(result.error ?? "", /empty model catalog/)
  } finally {
    emptyServer.close()
  }
})
