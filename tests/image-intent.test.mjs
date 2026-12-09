// Image intent routing: making a picture, changing one, or neither.
//
// The cases below are the ones that actually go wrong in practice: a request
// that names a format, a request for a prompt, a request to find an existing
// picture, and a question about one. Each contains an image word and a verb, so
// a single keyword check cannot tell them apart.
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)
const { imageIntent, wantsImage } = await import("../lib/create-image/intent.ts")

const kindOf = (text, context) => imageIntent(text, context).kind

/* ── Making a picture ───────────────────────────────────────────────────── */

test("a request for a picture makes one", () => {
  for (const text of [
    "Generate a good icon for it.",
    "Make me a logo.",
    "Create a wallpaper.",
    "Draw a fox in watercolour",
    "Design a poster for a jazz night",
    "Can you make me a photo of a lighthouse in fog?",
    "I need an illustration of a paper boat",
    "Paint a sunset over the harbour",
    "Render a 3D mockup of a coffee cup",
    "Create an avatar for my profile",
  ]) {
    assert.equal(kindOf(text), "generate", text)
  }
})

test("a bare description that names the thing to make still makes one", () => {
  assert.equal(kindOf("A wallpaper of a lake at night"), "generate")
  assert.equal(kindOf("An icon for a coffee shop"), "generate")
})

test("a request about a subject we were just discussing uses the context", () => {
  const context = { previousUser: "Tell me about the Iberian lynx" }
  const intent = imageIntent("Make an icon for it", context)
  assert.equal(intent.kind, "generate")
  assert.match(intent.prompt, /Iberian lynx/)
  assert.match(intent.prompt, /Make an icon for it/)
})

/* ── Changing a picture ─────────────────────────────────────────────────── */

test("a change to an attached image is an edit", () => {
  const intent = imageIntent("Redesign this screenshot", { hasAttachment: true })
  assert.equal(intent.kind, "edit")
  assert.equal(intent.hasReference, true)
})

test("a change to an earlier picture is an edit", () => {
  const context = { previousImage: "A fox in watercolour" }
  assert.equal(kindOf("Make the previous image more realistic", context), "edit")
  assert.equal(kindOf("Generate another version", context), "edit")
  assert.equal(kindOf("Make it cleaner", context), "edit")
  assert.equal(kindOf("Same but warmer", context), "edit")
  assert.equal(kindOf("Redesign it with a flatter style", context), "edit")
})

test("colouring an attached picture is an edit", () => {
  for (const text of [
    "Add color to this",
    "Add colour to this",
    "Colour it in",
    "Color this in",
    "Colorize this",
    "Paint it blue",
    "Fill the body with dark wood",
  ]) {
    assert.equal(kindOf(text, { hasAttachment: true }), "edit", text)
  }
})

test("asking about a picture's colour is not an edit", () => {
  for (const text of [
    "What color is this?",
    "Which colors are in this image?",
    "How many colors does this use?",
  ]) {
    assert.equal(kindOf(text, { hasAttachment: true }), "none", text)
  }
})

test("an edit with no picture to change does not invent one", () => {
  assert.equal(kindOf("Make it cleaner"), "none")
  assert.equal(kindOf("Generate another version"), "none")
  assert.equal(kindOf("Color this in"), "none")
})

test("an edit prompt keeps the earlier subject when there is no image", () => {
  const intent = imageIntent("Make it cleaner", {
    previousUser: "A watercolour fox",
  })
  assert.equal(intent.kind, "edit")
  assert.match(intent.prompt, /watercolour fox/)
  assert.match(intent.prompt, /cleaner/)
})

test("a normal text follow-up after a plain-text turn is never an image edit", () => {
  const context = { previousUser: "why did u say that" }
  for (const text of [
    "improve: Orlon is soon gonna offer 10$ a month api that offers plenty of ai models :thumbsup:",
    "Make it simpler",
    "Tell me more",
    "Try again",
    "Can you refine that explanation?",
  ]) {
    assert.equal(kindOf(text, context), "none", text)
  }
})

/* ── Not making a picture ───────────────────────────────────────────────── */

test("an explicitly requested format is written as code", () => {
  for (const text of [
    "Give me an SVG icon.",
    "Write an SVG logo for a bakery",
    "Create an HTML banner",
    "Make me a CSS icon",
    "Generate a base64 PNG",
    "Draw it in ASCII art",
    "Give me the React component for a logo",
  ]) {
    assert.equal(kindOf(text), "none", text)
  }
})

test("a prompt for a generator is text, not a picture", () => {
  for (const text of [
    "Write a prompt for an image generator.",
    "Write me a prompt for a picture of a fox",
    "What prompt should I use in Midjourney?",
    "Which image generator is best for logos?",
    "How do I make a logo in Illustrator?",
    "Tips for creating a good logo",
  ]) {
    assert.equal(kindOf(text), "none", text)
  }
})

test("finding an existing picture is a search, not a generation", () => {
  for (const text of [
    "Find an existing picture of Earth.",
    "Find me a photo of the Eiffel Tower",
    "Search for images of red pandas",
    "Show me a picture of a 1969 Mustang",
    "Where can I download a picture of Saturn?",
    "Look for a stock photo of a laptop",
  ]) {
    assert.equal(kindOf(text), "none", text)
  }
})

test("a question about a picture is a discussion", () => {
  for (const text of [
    "What's wrong with this logo?",
    "Describe the image I attached",
    "Explain this picture",
    "Analyse this screenshot",
    "What does this icon mean?",
    "Review this poster for me",
  ]) {
    assert.equal(kindOf(text), "none", text)
  }
})

test("code and ordinary conversation never make a picture", () => {
  for (const text of [
    "Fix this React component so the modal closes on escape",
    "What is the capital of Portugal?",
    "Summarise this article",
    "```svg\n<svg></svg>\n```",
    "",
    "   ",
  ]) {
    assert.equal(kindOf(text), "none", text)
  }
})

/* ── The shape callers rely on ──────────────────────────────────────────── */

test("wantsImage is the same decision, as a boolean", () => {
  assert.equal(wantsImage("Make me a logo."), true)
  assert.equal(wantsImage("Give me an SVG icon."), false)
})

test("every decision names a reason", () => {
  for (const text of [
    "Make me a logo.",
    "Give me an SVG icon.",
    "Find a picture of Earth",
    "Make it cleaner",
    "",
  ]) {
    const intent = imageIntent(text)
    assert.ok(intent.reason && intent.reason.length > 2, text)
  }
})

/* ── "Draw" in its figurative sense ─────────────────────────────────────── */

test("figurative drawing is writing, not a picture", () => {
  for (const text of [
    "Draw a conclusion from this report",
    "Draw a comparison between the two plans",
    "Draw on your experience here",
    "Draw attention to the risks",
    "Draw inspiration from the Bauhaus",
    "Draw up a shortlist of candidates",
    "Draw out the key points",
    "Draw a line under the old approach",
    "Drawing on the data, summarise the trend",
    "Paint a picture of what the future looks like",
  ]) {
    assert.equal(kindOf(text), "none", text)
  }
})

test("a real drawing request still draws", () => {
  for (const text of [
    "Draw a fox in watercolour",
    "Sketch a chair from the side",
    "Paint a landscape at dusk",
    "Illustrate a children's book cover",
    "Draw a picture of a lighthouse",
  ]) {
    assert.equal(kindOf(text), "generate", text)
  }
})

test("a diagram is a structured piece, not an image", () => {
  assert.equal(kindOf("Draw a flowchart of the signup process"), "none")
  assert.equal(kindOf("Sketch a wireframe for the settings page"), "none")
})

test("a described scene with no image word is still a picture", async () => {
  const { imageIntent } = await import("../lib/create-image/intent.ts")
  for (const q of ["Create a snowy mountain cabin under the northern lights", "generate a sunset over the ocean", "make a cyberpunk city at night"])
    assert.equal(imageIntent(q).kind, "generate", q)
  for (const q of ["create a study plan", "make a dragon story", "Create a website for my bakery", "create a list of fantasy names", "generate a function that renders stars", "write a shader that makes stars"])
    assert.equal(imageIntent(q).kind, "none", q)
})

test("everyday and bare phrasings make a picture", async () => {
  const { imageIntent } = await import("../lib/create-image/intent.ts")
  for (const text of [
    "can u make a pic of a cat astronaut",
    "picture of a cozy cabin at night",
    "photo of a golden retriever on a beach",
    "an image of a samurai in the rain",
    "make me a pfp of a fox",
  ]) {
    assert.equal(imageIntent(text).kind, "generate", text)
  }
})

test("drawing requests in other languages make a picture", async () => {
  const { imageIntent } = await import("../lib/create-image/intent.ts")
  for (const text of [
    "dibuja un gato",
    "dibújame un dragón",
    "dessine un chat",
    "dessine-moi un mouton",
    "zeichne einen Hund",
    "crea una imagen de un perro en la playa",
    "génère une image d'un château",
    "erstelle ein Bild von einem Wald",
  ]) {
    assert.equal(imageIntent(text).kind, "generate", text)
  }
})

test("word pictures and rendering text are not image requests", async () => {
  const { imageIntent } = await import("../lib/create-image/intent.ts")
  for (const text of [
    "paint me a picture with words of a rainy day",
    "describe it in prose, paint a picture of the scene",
    "render this markdown",
    "render the html below",
    "can you render that latex equation",
  ]) {
    assert.equal(imageIntent(text).kind, "none", text)
  }
})
