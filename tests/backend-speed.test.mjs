import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { afterEach, test } from "node:test"
import { getOrlonModels, invalidateOrlonCatalog } from "../lib/orlon/catalog.ts"
import { galleryThumb } from "../lib/orlon/gallery-thumb.ts"

const realFetch = globalThis.fetch
const realNow = Date.now
afterEach(() => {
  globalThis.fetch = realFetch
  Date.now = realNow
  invalidateOrlonCatalog()
})

const picture = (size = 1000) =>
  new Response(new Uint8Array(size), { headers: { "Content-Type": "image/jpeg" } })

function tools({ fails = false } = {}) {
  const kept = new Map()
  const made = []
  return {
    kept,
    made,
    env: {
      store: {
        get: async (key) => kept.get(key) ?? null,
        put: async (key, value) => void kept.set(key, value),
        delete: async (key) => void kept.delete(key),
      },
      images: {
        input: () => ({
          transform: (options) => ({
            output: async () => {
              if (fails) throw new Error("no")
              made.push(options)
              return { response: () => new Response(new Uint8Array(10)) }
            },
          }),
        }),
      },
    },
  }
}

test("a preview is made once, then reused", async () => {
  const t = tools()
  const first = await galleryThumb("a", async () => picture(), t.env)
  assert.equal(first.headers.get("content-type"), "image/webp")
  assert.equal((await first.arrayBuffer()).byteLength, 10)
  const again = await galleryThumb("a", async () => picture(), t.env)
  assert.equal((await again.arrayBuffer()).byteLength, 10)
  assert.equal(t.made.length, 1)
})

test("a removed picture stops showing even when a preview is kept", async () => {
  const t = tools()
  await galleryThumb("a", async () => picture(), t.env)
  const gone = await galleryThumb("a", async () => new Response("{}", { status: 404 }), t.env)
  assert.equal(gone.status, 404)
  assert.equal(t.kept.size, 0)
})

test("if a preview can't be made the original still shows", async () => {
  const reply = await galleryThumb("a", async () => picture(1234), tools({ fails: true }).env)
  assert.equal(reply.headers.get("content-type"), "image/jpeg")
  assert.equal((await reply.arrayBuffer()).byteLength, 1234)
  const local = await galleryThumb("a", async () => picture(99), null)
  assert.equal((await local.arrayBuffer()).byteLength, 99)
})

test("an ageing model list is shown at once and refreshed behind it", async () => {
  let calls = 0
  let release
  globalThis.fetch = async () => {
    calls++
    if (calls > 1) await new Promise((done) => (release = done))
    return Response.json({ models: [{ id: "google/gemini-x", name: `Gemini ${calls}`, tier: "free", guestAllowed: true }] })
  }
  assert.equal((await getOrlonModels()).models[0].name, "Gemini 1")
  const later = realNow() + 6 * 60_000
  Date.now = () => later
  assert.equal((await getOrlonModels()).models[0].name, "Gemini 1", "nobody waits for the refresh")
  await new Promise((done) => setTimeout(done, 20))
  assert.equal(calls, 2)
  release()
  await new Promise((done) => setTimeout(done, 20))
  assert.equal((await getOrlonModels()).models[0].name, "Gemini 2")
})

test("a list that is too old is never shown without checking", async () => {
  let calls = 0
  globalThis.fetch = async () =>
    Response.json({ models: [{ id: "google/gemini-x", name: `Gemini ${++calls}`, tier: "free", guestAllowed: true }] })
  await getOrlonModels()
  const later = realNow() + 2 * 60 * 60_000
  Date.now = () => later
  assert.equal((await getOrlonModels()).models[0].name, "Gemini 2")
})

test("replies start with the answer, not a name row", () => {
  const source = readFileSync("app/components/chat/message-assistant.tsx", "utf8")
  assert.doesNotMatch(source, /ReplyByline/)
})
