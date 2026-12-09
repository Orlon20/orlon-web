import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { normalizeError } from "../lib/errors.ts"
import {
  ART_STYLES,
  ART_TO_3D_STORAGE_KEY,
  buildImprovePrompt,
  GUIDE_OVERLAYS,
  PALETTE_SWATCHES,
  PAPER_TONES,
} from "../lib/create-art/presets.ts"

test("ART_STYLES, GUIDE_OVERLAYS, PALETTE_SWATCHES, and buildImprovePrompt produce clean bounded instructions", () => {
  assert.ok(ART_STYLES.length >= 8)
  assert.ok(ART_STYLES.some((s) => s.id === "ui_mockup"))
  assert.ok(ART_STYLES.some((s) => s.id === "diagram"))
  assert.ok(GUIDE_OVERLAYS.length >= 5)
  assert.ok(PALETTE_SWATCHES.length >= 10)
  assert.ok(PAPER_TONES.length >= 3)

  const defaultPrompt = buildImprovePrompt("", "enhance")
  assert.match(defaultPrompt, /preserving the exact composition/i)

  const customPrompt = buildImprovePrompt("clean SaaS sidebar", "ui_mockup")
  assert.match(customPrompt, /wireframe sketch/i)
  assert.match(customPrompt, /clean SaaS sidebar/)
})

test("Art Canvas integrates with CREATE_NAV and supports Art-to-3D handoff", () => {
  const createNav = readFileSync(
    new URL("../app/components/layout/sidebar/create-nav.ts", import.meta.url),
    "utf8"
  )
  const artPage = readFileSync(
    new URL("../app/(app)/create/art/page.tsx", import.meta.url),
    "utf8"
  )
  const artView = readFileSync(
    new URL("../app/(app)/create/art/art-canvas-view.tsx", import.meta.url),
    "utf8"
  )
  const view3d = readFileSync(
    new URL("../app/(app)/create/3d/create3d-view.tsx", import.meta.url),
    "utf8"
  )

  assert.match(createNav, /href:\s*"\/create\/art"/)
  assert.match(artPage, /ArtCanvasView/)
  assert.match(artView, />Improve</)
  assert.match(artView, /\/api\/orlon\/images/)
  assert.match(artView, /Make 3D/)
  assert.match(artView, /sendTo3DCreator/)
  assert.ok(view3d.includes("ART_TO_3D_STORAGE_KEY"))
  assert.equal(typeof ART_TO_3D_STORAGE_KEY, "string")

  const imgErr502 = normalizeError({
    surface: "image",
    requestId: "art-test-502",
    status: 502,
    raw: "The image service returned no image.",
  })
  assert.notEqual(imgErr502.category, "attachment")

  const imgErr400 = normalizeError({
    surface: "image",
    requestId: "art-test-400",
    status: 400,
    raw: "Choose a valid JPEG, PNG, or WebP image.",
  })
  assert.equal(imgErr400.category, "image")
})
