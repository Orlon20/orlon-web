// The pieces Orlon's web worker writes into answers render here instead of
// falling back to bare lines of text, and the model is told they exist.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const { parseSpec, isUiBlock } = await import("../lib/orlon-ui/schema.ts")
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
const ui = (spec) => JSON.stringify({ v: 1, ...spec })

test("worker pieces validate and are clamped", () => {
  const items = parseSpec(ui({ type: "items", kind: "product", items: [{ name: "ASUS Zenbook 14 OLED", label: "Best value", facts: ["OLED", "1.2 kg", "a", "b", "c"], price: "$799", url: "javascript:alert(1)" }] }))
  assert.equal(items.type, "items")
  assert.equal(items.items[0].facts.length, 4)
  assert.equal(items.items[0].url, null, "only http(s) links survive")

  const recipe = parseSpec(ui({ type: "recipe", servings: 2, ingredients: [{ amount: 200, unit: "g", item: "pasta" }, "salt"], steps: ["Boil."] }))
  assert.equal(recipe.ingredients[1].amount, null)

  assert.equal(parseSpec(ui({ type: "timer", mode: "countdown", seconds: 0 })), null)
  assert.equal(parseSpec(ui({ type: "timer", mode: "countdown", seconds: 1500 })).seconds, 1500)
  assert.equal(parseSpec(ui({ type: "timer", mode: "date", target: "not a date" })), null)

  const savings = parseSpec(ui({ type: "savings", currency: "usd", rows: [{ current: "A", currentPrice: 10, alternative: "B", alternativePrice: 5 }, { current: "C", currentPrice: -1, alternative: "D", alternativePrice: 1 }] }))
  assert.equal(savings.rows.length, 1, "negative prices are dropped")
  assert.equal(savings.currency, "USD", "a bad currency code falls back")

  assert.equal(parseSpec(ui({ type: "rank", goals: [{ name: "Web", rows: [{ name: "JS", score: 140 }] }] })), null, "scores stay 0-100")
  assert.equal(parseSpec(ui({ type: "map", near: "LA", points: [{ label: "Getty" }] })).points.length, 1)
  assert.equal(parseSpec(ui({ type: "dashboard", metrics: [{ name: "x", periods: [{ name: "7D", labels: ["a"], values: [1] }] }] })), null, "a period needs two points")
})

test("worker pieces fenced as plain json are still recognised", () => {
  for (const type of ["items", "recipe", "timer", "savings", "rank", "map", "dashboard", "images"])
    assert.ok(isUiBlock("json", `{"v":1,"type":"${type}"`), type)
})

test("every worker piece has a renderer, a placeholder and a label", () => {
  const block = read("app/components/orlon-ui/orlon-ui-block.tsx")
  for (const type of ["items", "recipe", "timer", "savings", "rank", "map", "dashboard"]) {
    assert.match(block, new RegExp(`\\n  ${type}: \\(s\\) =>`), `${type} renderer`)
    assert.match(block, new RegExp(`\\n  ${type}: "h-`), `${type} placeholder`)
  }
})

test("the model is told about pictures, recipes and timers when they fit", async () => {
  const { buildOrlonInstructions, selectUiKinds, wantsPhotos } = await import("../lib/prompt/build.ts")
  assert.ok(selectUiKinds("what's the best laptop for college", "").includes("items"))
  assert.ok(selectUiKinds("how do i make carbonara", "").includes("recipe"))
  assert.ok(selectUiKinds("set a 25 minute pomodoro timer", "").includes("timer"))
  assert.ok(wantsPhotos("tell me about red pandas"))
  assert.ok(wantsPhotos("things to do in Kyoto"))
  assert.ok(!wantsPhotos("fix this python function"))
  assert.ok(!wantsPhotos("solve 2x + 3 = 9"))
  assert.match(buildOrlonInstructions({ latest: "tell me about red pandas" }), /"type":"images"/)
  assert.doesNotMatch(buildOrlonInstructions({ latest: "explain recursion" }), /"type":"images"/)
  const guide = buildOrlonInstructions({ latest: "best laptop for college under $800" })
  assert.match(guide, /items for physical products/)
  assert.doesNotMatch(guide, /picks for real product or place recommendations/)
})

test("image captions read like captions, not file names", async () => {
  const { cleanCaption } = await import("../lib/orlon/image-caption.ts")
  assert.equal(cleanCaption("File:Ailurus fulgens (Panda roux) 128.jpg", "red panda"), "Ailurus fulgens (Panda roux)")
  assert.equal(cleanCaption("File:IMG_20190501_123456.jpg", "red panda"), "Red panda")
})

test("item pictures and web images only pass through Orlon's own relay", () => {
  const item = read("app/api/orlon/item-image/route.ts")
  assert.match(item, /\/api\/orlon\/web-image\?u=/)
  const relay = read("app/api/orlon/web-image/route.ts")
  assert.match(relay, /target\.protocol !== "https:"/)
  assert.match(relay, /\/\^image\\\/\//)
  assert.match(relay, /X-Content-Type-Options/)
})
