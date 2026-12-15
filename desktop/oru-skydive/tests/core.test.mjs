import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)

const {
  createPkceBundle,
  buildOrlonAuthorizeUrl,
} = require("../dist/main/main/auth.js")
const {
  resolveDeepSeekEndpoint,
  parseSseDataPayload,
  mergeToolCallDeltas,
  finalizeToolCalls,
} = require("../dist/main/main/deepseek-client.js")
const {
  parseTesseractTsv,
  formatObservationForDeepSeek,
} = require("../dist/main/main/screen-perception.js")
const {
  clampCoords,
  normalizeKeyCombo,
} = require("../dist/main/main/computer-control.js")
const { LocalStore } = require("../dist/main/main/store.js")
const { speechText, speechChunks } = require("../dist/main/shared/speech.js")
const { DEFAULT_SETTINGS } = require("../dist/main/shared/types.js")

test("PKCE bundle matches Orlon code-auth constraints", () => {
  const bundle = createPkceBundle()
  assert.match(bundle.verifier, /^[a-f0-9]{64}$/)
  assert.match(bundle.challenge, /^[A-Za-z0-9_-]{43}$/)
  assert.match(bundle.state, /^[a-f0-9]{32}$/)

  const url = new URL(buildOrlonAuthorizeUrl("https://orlon.org/", bundle, 43123))
  assert.equal(url.origin, "https://orlon.org")
  assert.equal(url.pathname, "/auth/code")
  assert.equal(url.searchParams.get("challenge"), bundle.challenge)
  assert.equal(url.searchParams.get("state"), bundle.state)
  assert.equal(url.searchParams.get("port"), "43123")
})

test("DeepSeek endpoint resolution supports Orlon, GPU Router, MartLLM, and Custom modes", () => {
  const orlonEp = resolveDeepSeekEndpoint(
    { ...DEFAULT_SETTINGS, backendMode: "orlon", model: "gpurouter:deepseek/deepseek-v4-flash" },
    "tok_123",
    "0123456789abcdef0123456789abcdef"
  )
  assert.equal(orlonEp.url, "https://orlon.org/api/orlon/code-chat/chat/completions")
  assert.equal(orlonEp.model, "gpurouter:deepseek/deepseek-v4-flash")
  assert.equal(orlonEp.headers.Authorization, "Bearer tok_123")

  const gpuEp = resolveDeepSeekEndpoint(
    {
      ...DEFAULT_SETTINGS,
      backendMode: "gpurouter",
      model: "gpurouter:deepseek/deepseek-v4-flash",
      fallbackApiKey: "gpu_live_key",
    },
    "",
    "0123456789abcdef0123456789abcdef"
  )
  assert.equal(gpuEp.url, "https://gpurouter.io/v1/chat/completions")
  assert.equal(gpuEp.model, "deepseek/deepseek-v4-flash")
  assert.equal(gpuEp.headers.Authorization, "Bearer gpu_live_key")

  const martEp = resolveDeepSeekEndpoint(
    {
      ...DEFAULT_SETTINGS,
      backendMode: "martllm",
      model: "martllm:deepseek/deepseek-r1-0528",
      fallbackApiKey: "ull_test_key",
    },
    "",
    "0123456789abcdef0123456789abcdef"
  )
  assert.equal(martEp.url, "https://api.martllm.com/v1/chat/completions")
  assert.equal(martEp.model, "deepseek/deepseek-r1-0528")
})

test("DeepSeek SSE parser and streamed tool-call accumulator work end-to-end", () => {
  assert.equal(parseSseDataPayload("data: [DONE]"), "[DONE]")
  assert.equal(parseSseDataPayload(": keep-alive"), null)
  const chunk = parseSseDataPayload('data: {"choices":[{"delta":{"content":"Hi"}}]}')
  assert.equal(chunk.choices[0].delta.content, "Hi")

  const map = new Map()
  const started = []
  mergeToolCallDeltas(
    map,
    [{ index: 0, id: "call_1", function: { name: "mouse_click", arguments: '{"x":' } }],
    (n) => started.push(n)
  )
  mergeToolCallDeltas(map, [{ index: 0, function: { arguments: '420,"y":210}' } }])
  const calls = finalizeToolCalls(map)
  assert.deepEqual(started, ["mouse_click"])
  assert.equal(calls.length, 1)
  assert.equal(calls[0].function.name, "mouse_click")
  assert.equal(calls[0].function.arguments, '{"x":420,"y":210}')
})

test("Tesseract TSV parser groups words into scaled UI boxes", () => {
  const tsv = [
    "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext",
    "5\t1\t1\t1\t1\t1\t100\t50\t40\t16\t92\tNew",
    "5\t1\t1\t1\t1\t2\t146\t50\t44\t16\t95\tChat",
    "5\t1\t2\t1\t1\t1\t200\t100\t20\t10\t15\tnoise",
  ].join("\n")

  const boxes = parseTesseractTsv(tsv, 2, 2, 1)
  assert.equal(boxes.length, 1)
  assert.equal(boxes[0].name, "New Chat")
  assert.equal(boxes[0].x, 200)
  assert.equal(boxes[0].y, 100)
  assert.equal(boxes[0].width, 180)
  assert.equal(boxes[0].height, 32)
  assert.equal(boxes[0].centerX, 290)
  assert.equal(boxes[0].centerY, 116)

  const formatted = formatObservationForDeepSeek({
    capturedAt: Date.now(),
    displayWidth: 1920,
    displayHeight: 1080,
    scaleFactor: 1,
    cursorX: 500,
    cursorY: 400,
    activeWindow: "Firefox: Orlon",
    openWindows: ["Firefox: Orlon"],
    clipboardPreview: "",
    elements: boxes,
    perceptionNotes: [],
  })
  assert.match(formatted, /Firefox: Orlon/)
  assert.match(formatted, /"New Chat" center=\(290,116\)/)
})

test("Computer control helpers clamp coordinates and normalize key combos", () => {
  assert.deepEqual(clampCoords(-50, 5000, 1920, 1080), { x: 0, y: 1079 })
  assert.deepEqual(normalizeKeyCombo("Cmd + Shift + Return"), ["super", "shift", "enter"])
  assert.deepEqual(normalizeKeyCombo("Control+Option+Esc"), ["ctrl", "alt", "escape"])
})

test("Speech preparation strips Markdown and splits cleanly", () => {
  const clean = speechText("**Done!** Clicked `Compose` [1] and ran ```bash\nls\n``` successfully.")
  assert.equal(clean, "Done! Clicked Compose and ran successfully.")
  const chunks = speechChunks("First sentence. Second sentence.", 20)
  assert.deepEqual(chunks, ["First sentence.", "Second sentence."])
})

test("LocalStore persists settings and Orlon session cleanly", () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "oru-skydive-test-"))
  try {
    const store1 = new LocalStore(tmpDir)
    assert.match(store1.getDeviceId(), /^[a-f0-9]{32}$/)
    store1.updateSettings({ model: "gpurouter:deepseek/deepseek-r1-0528", oruAccessory: "crown" })
    store1.setSession("secret_token_abc", { username: "john", plan: "pro" })

    const store2 = new LocalStore(tmpDir)
    assert.equal(store2.getDeviceId(), store1.getDeviceId())
    assert.equal(store2.getSettings().model, "gpurouter:deepseek/deepseek-r1-0528")
    assert.equal(store2.getSettings().oruAccessory, "crown")
    assert.equal(store2.getToken(), "secret_token_abc")
    assert.equal(store2.getAccount()?.username, "john")

    store2.clearSession()
    assert.equal(store2.getToken(), "")
    assert.equal(store2.getAccount(), null)
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
