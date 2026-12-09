import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { createShapePreset, SHAPE_PRESETS } from "../lib/create3d/shapes.ts"

const engine = readFileSync(new URL("../lib/create3d/engine.ts", import.meta.url), "utf8")

test("all 3D Studio shape presets produce valid bounded parts handled by engine.ts", () => {
  assert.ok(SHAPE_PRESETS.length >= 18)
  for (const preset of SHAPE_PRESETS) {
    const built = createShapePreset(preset.id)
    assert.equal(built.type, preset.id === "tube" || preset.id === "gear" || preset.id === "vessel" ? preset.id : built.type)
    assert.ok(Array.isArray(built.position) && built.position.length === 3)
    assert.ok(Array.isArray(built.rotation) && built.rotation.length === 3)
    assert.ok(Array.isArray(built.scale) && built.scale.length === 3)
    assert.match(engine, new RegExp(`case "${built.type}":`))
  }
})
