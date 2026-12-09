import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { CHAT_MODEL3D, chatModel3dOf, extractChatModel3d } from "../lib/create3d/chat.ts"
import {
  analyzePrintReadiness,
  formatDimensionsLine,
  isInlineModelBlock,
  parseInlineModel3D,
  STUDIO_FINISH_PRESETS,
  summarizeDimensions,
} from "../lib/create3d/inspect.ts"
import { normalizeInlineUiFences } from "../lib/message-format.ts"

const makePart = (overrides = {}) => ({
  type: "box",
  name: "Block",
  position: [0, 0.5, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  color: "#c8ced6",
  material: "plastic",
  metalness: 0,
  roughness: 0.45,
  opacity: 1,
  ...overrides,
})

test("summarizeDimensions computes extent and formats mm/cm/in cleanly", () => {
  const dims = summarizeDimensions([
    makePart({ position: [0, 0.5, 0], scale: [2, 1, 1], material: "wood" }),
    makePart({ type: "cylinder", position: [0, 1.5, 0], radius: 0.5, height: 1, scale: [1, 1, 1], material: "metal" }),
  ])
  assert.equal(dims.partCount, 2)
  assert.deepEqual(dims.materials, ["wood", "metal"])
  assert.equal(dims.width, 2)
  assert.equal(dims.height, 2)
  assert.equal(dims.depth, 1)
  assert.equal(formatDimensionsLine(dims, "mm"), "100 × 50 × 100 mm")
  assert.equal(formatDimensionsLine(dims, "cm"), "10.0 × 5.0 × 10.0 cm")
  assert.equal(formatDimensionsLine(dims, "in"), "3.94 × 1.97 × 3.94 in")
})

test("analyzePrintReadiness validates connected assemblies and flags floating or ultra-thin parts", () => {
  const ready = analyzePrintReadiness([
    makePart({ name: "Base", position: [0, 0.5, 0], scale: [1.2, 1, 1.2] }),
    makePart({ name: "Cap", position: [0, 1.2, 0], scale: [0.8, 0.5, 0.8] }),
  ])
  assert.equal(ready.status, "ready")
  assert.ok(ready.checks.every((c) => c.severity === "pass"))

  const warned = analyzePrintReadiness([
    makePart({ name: "Base", position: [0, 0.5, 0], scale: [6, 1, 1] }),
    makePart({ name: "Floating Pin", position: [0, 3.5, 0], scale: [0.01, 0.2, 0.2] }),
  ])
  assert.equal(warned.status, "warning")
  assert.equal(warned.checks.find((c) => c.id === "floating")?.severity, "warn")
  assert.equal(warned.checks.find((c) => c.id === "thickness")?.severity, "warn")
  assert.equal(warned.checks.find((c) => c.id === "bed")?.severity, "warn")
})

test("STUDIO_FINISH_PRESETS use valid hex colors and bounded PBR properties", () => {
  assert.ok(STUDIO_FINISH_PRESETS.length >= 6)
  for (const preset of STUDIO_FINISH_PRESETS) {
    assert.match(preset.color, /^#[0-9a-f]{6}$/i)
    assert.ok(preset.metalness >= 0 && preset.metalness <= 1)
    assert.ok(preset.roughness >= 0 && preset.roughness <= 1)
    assert.ok(preset.opacity > 0 && preset.opacity <= 1)
  }
})

test("parseInlineModel3D validates fenced orlon-3d specs and clamps out-of-bounds fields", () => {
  assert.equal(isInlineModelBlock("orlon-3d"), true)
  assert.equal(isInlineModelBlock("orlon_3d"), true)
  assert.equal(isInlineModelBlock("json"), false)

  const parsed = parseInlineModel3D(
    JSON.stringify({
      name: "Espresso Tamper",
      parts: [
        { type: "cylinder", name: "Base", position: [0, 0.25, 0], radius: 0.6, height: 0.5, color: "#c8ced6", material: "metal" },
        { type: "unknown-evil-shape", position: [999, 1, 0], scale: [0, 1, 1], color: "javascript:alert(1)" },
      ],
    })
  )
  assert.ok(parsed)
  assert.equal(parsed.name, "Espresso Tamper")
  assert.equal(parsed.parts.length, 2)
  assert.equal(parsed.parts[0].type, "cylinder")
  assert.equal(parsed.parts[1].type, "box")
  assert.equal(parsed.parts[1].position[0], 25)
  assert.equal(parsed.parts[1].scale[0], 0.02)
  assert.equal(parsed.parts[1].color, "#9ca3af")
  assert.equal(parseInlineModel3D("not json"), null)
  assert.equal(parseInlineModel3D('{"name":"Empty","parts":[]}'), null)
})

test("extractChatModel3d and chatModel3dOf handle id+count annotations and normalize orlon-3d fences", () => {
  const fromCount = extractChatModel3d({ id: "model_1234", name: "Desk Lamp", parts: 12 })
  assert.deepEqual(fromCount, { id: "model_1234", name: "Desk Lamp", partCount: 12 })

  const found = chatModel3dOf([
    { type: "orlon-turn" },
    { type: CHAT_MODEL3D, id: "abc_9876", name: "Ceramic Mug", partCount: 6 },
  ])
  assert.deepEqual(found, { id: "abc_9876", name: "Ceramic Mug", partCount: 6 })

  const normalized = normalizeInlineUiFences('Here it is: ```orlon-3d {"name":"Cube","parts":[{"type":"box"}]}')
  assert.match(normalized, /\n```orlon-3d\n\{/)
})

test("Chat inline 3D components preserve lazy Three.js loading", () => {
  const messageAssistant = readFileSync(new URL("../app/components/chat/message-assistant.tsx", import.meta.url), "utf8")
  const markdown = readFileSync(new URL("../components/prompt-kit/markdown.tsx", import.meta.url), "utf8")
  const stage = readFileSync(new URL("../app/(app)/create/3d/stage.tsx", import.meta.url), "utf8")
  assert.doesNotMatch(messageAssistant, /from\s+["']three["']|from\s+["']@\/lib\/create3d\/engine["']/)
  assert.doesNotMatch(markdown, /from\s+["']three["']|from\s+["']@\/lib\/create3d\/engine["']/)
  assert.match(stage, /import\("@\/lib\/create3d\/engine"\)/)
})
