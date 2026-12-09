// Local development has no private route to the image worker, so images go
// straight to the image API instead. Production never takes this path.
import assert from "node:assert/strict"
import { test } from "node:test"

const { generateDirectImage } = await import("../lib/orlon/image-direct.ts")

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

test("a direct image comes back as an inline picture the chat can show", async () => {
  const calls = []
  const result = await generateDirectImage({
    prompt: "  a red fox   in snow ",
    image: "data:image/jpeg;base64,QUJD",
    token: "tok",
    fetcher: async (path, init) => {
      calls.push({ path, init })
      return new Response(JSON.stringify({ image: PNG }), { status: 200 })
    },
  })
  assert.equal(calls[0].path, "/v1/image")
  assert.equal(calls[0].init.headers.Authorization, "Bearer tok")
  assert.deepEqual(JSON.parse(calls[0].init.body), { prompt: "  a red fox   in snow ", image: "QUJD" })
  assert.equal(result.ok, true)
  assert.match(result.image.src, /^data:image\/png;base64,iVBOR/)
  assert.equal(result.image.title, "a red fox in snow")
  assert.equal(result.image.fallback, true)
})

test("an API refusal keeps its status and message", async () => {
  const result = await generateDirectImage({
    prompt: "x",
    token: "tok",
    fetcher: async () =>
      new Response(JSON.stringify({ error: "Image limit reached", code: "image_limit" }), { status: 429 }),
  })
  assert.equal(result.ok, false)
  assert.equal(result.status, 429)
  assert.equal(result.body.code, "image_limit")
})
