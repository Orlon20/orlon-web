// The generator gets a description, not a request; the person's look wins.
import assert from "node:assert/strict"
import { test } from "node:test"

const { polishImagePrompt, imageSubject } = await import("../lib/create-image/polish.ts")

test("the request wrapper is removed and the subject kept word for word", () => {
  assert.equal(imageSubject("Create a snowy mountain cabin under the northern lights"), "Snowy mountain cabin under the northern lights")
  assert.equal(imageSubject("can you please make me an image of a red fox in snow"), "Red fox in snow")
  assert.equal(imageSubject("draw a cat"), "Cat")
})

test("a scene gets a wide cinematic brief; a logo stays flat", () => {
  assert.match(polishImagePrompt("Create a snowy mountain cabin under the northern lights"), /^Snowy mountain cabin under the northern lights, wide cinematic composition/)
  assert.match(polishImagePrompt("design a logo for my bakery called Crumb"), /clean vector logo/)
  assert.match(polishImagePrompt("a portrait of an old fisherman"), /soft directional light/)
})

test("a style the person chose is never overridden", () => {
  assert.equal(polishImagePrompt("make a watercolor painting of a lighthouse"), "Watercolor painting of a lighthouse")
  assert.equal(polishImagePrompt("anime girl on a rooftop at night"), "Anime girl on a rooftop at night")
})

test("an edit of an existing picture is passed through", () => {
  assert.equal(polishImagePrompt("make it warmer", { edit: true }), "Make it warmer")
})

test("the brief stays within the generator's 700 characters", () => {
  assert.ok(polishImagePrompt("a castle " + "very ".repeat(200)).length <= 700)
})
