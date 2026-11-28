import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, dirname } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { createRequire } from "node:module"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const require = createRequire(import.meta.url)
const ts = require("typescript")

// Transpile a TypeScript module from the repo into a temp directory so it can
// be imported without the Next.js bundler. Type-only imports are erased.
const workDir = mkdtempSync(join(tmpdir(), "model-catalog-test-"))

function loadTs(relativePath, name) {
  const source = readFileSync(join(root, relativePath), "utf8")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const file = join(workDir, `${name}.mjs`)
  writeFileSync(file, outputText)
  return file
}

const utilsFile = loadTs("lib/model-store/utils.ts", "utils")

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
  catalogFile = loadTs("lib/orlon/catalog.ts", "catalog")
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
  assert.equal(result.models.length, upstreamModels.length)
  assert.deepEqual(
    result.models.map((m) => m.id).sort(),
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
  assert.deepEqual(
    filterAndSortModels(models, [], "GEMINI", notHidden).map((m) => m.id),
    ["google/gemini-free"]
  )
  assert.deepEqual(
    filterAndSortModels(models, [], "anthropic", notHidden).map((m) => m.id),
    ["anthropic/claude-plus"]
  )
  assert.deepEqual(
    filterAndSortModels(models, [], "qwen3.8", notHidden).map((m) => m.id),
    ["qwen/qwen3.8-27b"]
  )
})

test("an empty upstream response is reported as an error, not a successful empty list", async () => {
  // The client must see an error state rather than silently showing no models.
  const emptyServer = createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" })
    res.end(JSON.stringify({ models: [] }))
  })
  await new Promise((resolve) => emptyServer.listen(0, "127.0.0.1", resolve))
  const emptyFile = loadTs("lib/orlon/catalog.ts", "catalog-empty")
  process.env.ORLON_API_BASE_URL = `http://127.0.0.1:${emptyServer.address().port}`
  const emptyCatalog = await import(`${pathToFileURL(emptyFile).href}?empty`)
  try {
    const result = await emptyCatalog.getOrlonModels(true, { token: null, key: "empty" })
    assert.equal(result.models.length, 0)
    assert.equal(result.stale, false)
    assert.match(result.error ?? "", /empty model catalog/)
  } finally {
    emptyServer.close()
  }
})
