// Discover's cards must not build their effect out of stacked compositing.
//
// The corruption on Android Chromium came from one card's effect, repeated 20
// to 40 times: a blended noise texture, two rims cut out with `mask-composite`,
// `isolation: isolate`, a rounded `overflow: hidden` clip and a transform on the
// wrapper. The GPU ran out of tiles and reused them, which showed up as
// duplicated, stretched fragments across the listings.
//
// These tests keep the cheap construction in place: one layer, moved with a
// transform, and no blend mode, mask or isolation context per card.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

/** CSS with comments removed, so a comment about a banned property is not a use. */
const rules = (source) => source.replace(/\/\*[\s\S]*?\*\//g, "")

const css = rules(read("components/ui/spotlight-card.css"))
const impl = rules(read("components/ui/spotlight-card-impl.jsx"))
const card = read("app/(app)/discover/opportunity-card.tsx")
const globals = rules(read("app/globals.css"))

/* ── One layer, moved by the compositor ─────────────────────────────────── */

test("the card effect uses no blend mode, mask or isolation", () => {
  for (const banned of [
    "mix-blend-mode",
    "mask-composite",
    "maskImage",
    "mask-image",
    "-webkit-mask",
    "isolation",
  ]) {
    assert.ok(
      !css.includes(banned),
      `spotlight-card.css must not use ${banned}`
    )
  }
})

test("the light moves with a transform, not a rewritten gradient", () => {
  assert.match(css, /\.spotlight-card__light\s*\{[\s\S]*?transform:\s*translate3d/)
  assert.match(css, /--spotlight-x/)
  // Opacity and transform are the only animated properties: both composite.
  const rule = css.slice(css.indexOf(".spotlight-card__light"))
  assert.match(rule.slice(0, 700), /transition:\s*opacity[^;]*transform/)
})

test("no frame loop runs for the effect", () => {
  assert.ok(!impl.includes("requestAnimationFrame"))
  assert.ok(!impl.includes("cancelAnimationFrame"))
  // The gradient is computed once, not on every move.
  assert.ok(!/\.style\.background\s*=/.test(impl))
})

test("the grain texture is gone", () => {
  assert.ok(!impl.includes("feTurbulence"))
  assert.ok(!impl.includes("NOISE"))
})

test("there is no light without a pointer to follow", () => {
  // A touch screen has no cursor; the layer is not painted there at all.
  assert.match(css, /@media \(hover: none\), \(pointer: coarse\)/)
  const block = css.slice(css.indexOf("@media (hover: none)"))
  assert.match(block.slice(0, 300), /display:\s*none/)
  // And the listener is not attached either.
  assert.match(impl, /\(hover: hover\) and \(pointer: fine\)/)
})

test("the rim is a border, not a masked layer", () => {
  assert.match(css, /\.spotlight-card\s*\{[\s\S]*?border:\s*1px solid/)
  assert.ok(!impl.includes("__border"))
  assert.ok(!impl.includes("__edge"))
})

test("listing cards use a single theme surface and remain keyboard-operable", () => {
  assert.match(card, /<button\s+type="button"\s+data-opportunity-id=/)
  assert.match(card, /bg-card border-border/)
  assert.match(card, /focus-visible:ring/)
  assert.doesNotMatch(card, /<SpotlightCard/)
})

/* ── The theme wash is composited, not repainted ────────────────────────── */

test("the animated themes move a layer instead of repainting the viewport", () => {
  const keyframes = globals.slice(globals.indexOf("@keyframes theme-drift"))
  const body = keyframes.slice(0, 500)
  assert.match(body, /transform:\s*translate3d/)
  assert.ok(
    !body.includes("background-position"),
    "animating background-position repaints the whole viewport every frame"
  )
})

test("the wash does not reserve a page-sized layer when motion is off", () => {
  const layer = globals.slice(
    globals.indexOf(":is(.aurora, .nebula, .tide) .orlon-app-shell::before")
  )
  // A running transform animation promotes the layer by itself; a permanent
  // will-change would keep it resident even with the drift switched off.
  assert.ok(!/will-change/.test(layer.slice(0, 400)))
})

test("the wash layer is oversized so the drift cannot expose an edge", () => {
  const layer = globals.slice(
    globals.indexOf(":is(.aurora, .nebula, .tide) .orlon-app-shell::before")
  )
  assert.match(layer.slice(0, 400), /inset:\s*-10%/)
})

test("personalisation keeps optional matching preferences within the compact form", () => {
  const tune = read("app/(app)/discover/tune-discover.tsx")
  assert.match(tune, /<details[^>]*group\/matching/)
  assert.match(tune, /Matching preferences/)
  assert.match(tune, /Save preferences/)
  assert.doesNotMatch(tune, /PersonaliseCard/)
})

/* ── Shared surfaces that had the same shape ────────────────────────────── */

test("a header control paints one background, not two", () => {
  const action = read("app/components/layout/header-action.tsx")
  const className = action.slice(action.indexOf('"text-foreground/90'))
  const line = className.slice(0, className.indexOf('",'))
  assert.ok(!/bg-background\s+max-md:bg-card/.test(line))
})

test("the share header fades with a gradient, not a blur under a mask", () => {
  const header = read("app/share/[chatId]/header.tsx")
  assert.ok(!header.includes("backdrop-blur"))
  assert.ok(!header.includes("-webkit-mask-image"))
  assert.match(header, /bg-linear-to-b from-background to-transparent/)
})
