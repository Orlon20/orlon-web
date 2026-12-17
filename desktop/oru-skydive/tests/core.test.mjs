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
  selectOrlonCodeDeepSeekModel,
  buildOrlonCodeEndpoint,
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

test("Orlon Code DeepSeek selector picks unlocked DeepSeek route automatically", () => {
  const picked = selectOrlonCodeDeepSeekModel([
    { id: "anthropic/claude-sonnet-5", locked: false },
    { id: "gpurouter:deepseek/deepseek-r1-0528", locked: false },
    { id: "gpurouter:deepseek/deepseek-v4-flash", locked: false },
    { id: "martllm:deepseek/deepseek-v4-flash", locked: true },
  ])
  assert.equal(picked, "gpurouter:deepseek/deepseek-v4-flash")

  const gatewayEp = buildOrlonCodeEndpoint({
    model: picked,
    orlonToken: "tok_123",
    deviceId: "0123456789abcdef0123456789abcdef",
  })
  assert.equal(gatewayEp.url, "https://orlon.org/api/orlon/code-chat/chat/completions")
  assert.equal(gatewayEp.headers.Authorization, "Bearer tok_123")

  const nativeEp = buildOrlonCodeEndpoint({
    model: "deepseek/deepseek-v4-flash",
    orlonToken: "tok_123",
    deviceId: "0123456789abcdef0123456789abcdef",
  })
  assert.equal(nativeEp.url, "https://api.orlon.org/v1/code/chat/completions")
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

test("LocalStore persists preferences and Orlon session cleanly", () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "oru-skydive-test-"))
  try {
    const store1 = new LocalStore(tmpDir)
    assert.match(store1.getDeviceId(), /^[a-f0-9]{32}$/)
    store1.updateSettings({ voiceReplies: false, oruAccessory: "crown", oruTint: "sky" })
    store1.setSession("secret_token_abc", { username: "john", plan: "pro" })

    const store2 = new LocalStore(tmpDir)
    assert.equal(store2.getDeviceId(), store1.getDeviceId())
    assert.equal(store2.getSettings().voiceReplies, false)
    assert.equal(store2.getSettings().oruAccessory, "crown")
    assert.equal(store2.getSettings().oruTint, "sky")
    assert.equal(store2.getToken(), "secret_token_abc")
    assert.equal(store2.getAccount()?.username, "john")

    store2.clearSession()
    assert.equal(store2.getToken(), "")
    assert.equal(store2.getAccount(), null)
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
