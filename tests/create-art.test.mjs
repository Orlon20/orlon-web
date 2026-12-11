import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { normalizeError } from "../lib/errors.ts"
import {
  ART_STYLES,
  ART_TO_3D_STORAGE_KEY,
  buildImprovePrompt,
  GUIDE_OVERLAYS,
  MAX_IMAGE_PROMPT,
  PALETTE_SWATCHES,
  PAPER_TONES,
} from "../lib/create-art/presets.ts"
import { constrainShape, floodFill } from "../lib/create-art/fill.ts"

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

test("a person's words lead the prompt and nothing is cut by the image service", () => {
  for (const style of ART_STYLES) {
    const short = buildImprovePrompt("a red fox in snow.", style.id)
    assert.ok(short.startsWith("a red fox in snow. "), style.id)
    const long = buildImprovePrompt("fox ".repeat(400), style.id)
    assert.ok(long.length <= MAX_IMAGE_PROMPT, `${style.id}: ${long.length}`)
    assert.match(long, /watermarks\.$/, "the rules survive a long description")
    assert.ok(MAX_IMAGE_PROMPT - short.length > 150, `${style.id} leaves room to describe`)
  }
})

/** A see-through 9x9 sheet with a black box whose edge is softly drawn. */
function sheet() {
  const width = 9
  const data = new Uint8ClampedArray(width * width * 4)
  const set = (x, y, a) => data.set([0, 0, 0, a], (y * width + x) * 4)
  for (let i = 1; i <= 7; i++)
    for (const [x, y] of [[i, 1], [i, 7], [1, i], [7, i]]) set(x, y, 255)
  for (let i = 2; i <= 6; i++)
    for (const [x, y] of [[i, 2], [i, 6], [2, i], [6, i]]) set(x, y, 128)
  return { width, height: width, data }
}
const pixel = (img, x, y) => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)]

test("fill stays inside its outline and leaves no pale rim", () => {
  const img = sheet()
  assert.equal(floodFill(img, 4, 4, "#ff0000"), true)
  assert.deepEqual(pixel(img, 4, 4), [255, 0, 0, 255])
  assert.deepEqual(pixel(img, 0, 0), [0, 0, 0, 0], "outside is untouched")
  assert.deepEqual(pixel(img, 1, 4), [0, 0, 0, 255], "the line stays a line")
  const edge = pixel(img, 2, 4)
  assert.equal(edge[3], 255, "colour runs under the soft edge")
  assert.ok(edge[0] > 100 && edge[0] < 150)
  assert.equal(floodFill(img, 4, 4, "#ff0000"), false, "filling again changes nothing")
})

test("Shift makes squares, and lines at 45 degree steps", () => {
  assert.deepEqual(constrainShape({ x: 0, y: 0 }, { x: 30, y: -10 }, "rect"), { x: 30, y: -30 })
  const line = constrainShape({ x: 0, y: 0 }, { x: 100, y: 4 }, "line")
  assert.ok(Math.abs(line.y) < 1e-9 && line.x > 99)
})

test("Make 3D always hands over the JPEG that 3D Creator accepts", () => {
  const view = readFileSync(
    new URL("../app/(app)/create/art/art-canvas-view.tsx", import.meta.url),
    "utf8"
  )
  assert.match(view, /sendTo3DCreator\(\(\) => pictureJpeg\(activeResult\.src\)\)/)
  assert.match(view, /sendTo3DCreator\(\(\) => sketchJpeg\(canvas, paper\.hex\)\)/)
})
