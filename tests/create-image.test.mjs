import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)

const {
  CHAT_IMAGE,
  chatImageOf,
  extractChatImage,
  normalizeImageId,
  normalizeImageSrc,
} = await import("../lib/create-image/chat.ts")
const { GET: getImage } = await import("../app/api/orlon/images/[[...path]]/route.ts")

test("extractChatImage accepts 32-hex ids, UUIDs, data URLs with whitespace, and OpenAI b64_json", () => {
  const hexId = "A".repeat(32)
  assert.deepEqual(extractChatImage({ id: hexId, title: "Sunset" }), {
    id: "a".repeat(32),
    src: null,
    title: "Sunset",
  })

  const uuid = "123e4567-e89b-12d3-a456-426614174000"
  assert.deepEqual(extractChatImage({ id: uuid }, "Fox"), {
    id: null,
    src: `/api/orlon/images/${uuid}`,
    title: "Fox",
  })

  const spacedDataUrl = "data:image/png;base64, iVBOR\nw0KGgo="
  const fromB64 = extractChatImage({
    data: [{ b64_json: "iVBORw0KGgo=", revised_prompt: "Crystal owl" }],
  })
  assert.equal(fromB64?.src, "data:image/png;base64,iVBORw0KGgo=")
  assert.equal(fromB64?.title, "Crystal owl")

  assert.equal(
    normalizeImageSrc(spacedDataUrl),
    "data:image/png;base64,iVBORw0KGgo="
  )
  assert.equal(normalizeImageSrc("/api/images/" + "b".repeat(32) + "/image"), "/api/orlon/images/" + "b".repeat(32))
  assert.equal(normalizeImageId("C".repeat(32)), "c".repeat(32))
})

test("chatImageOf resolves both id-backed and direct src annotations", () => {
  const hex = "f".repeat(32)
  assert.deepEqual(
    chatImageOf([{ type: CHAT_IMAGE, id: hex, title: "Mountain cabin" }]),
    {
      id: hex,
      title: "Mountain cabin",
      src: `/api/orlon/images/${hex}`,
    }
  )

  const png = "data:image/png;base64,iVBORw0KGgo="
  assert.deepEqual(
    chatImageOf([{ type: CHAT_IMAGE, id: hex, src: png, title: "Fallback" }]),
    {
      id: hex,
      title: "Fallback",
      src: png,
    }
  )
})

test("image proxy accepts content-type parameters and falls back to /api/images/:id/image", async (t) => {
  const id = "d".repeat(32)
  const seen = []
  t.mock.method(globalThis, "fetch", async (input) => {
    const path = new URL(input).pathname
    seen.push(path)
    if (path === `/api/images/${id}`) {
      return new Response(JSON.stringify({ id }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    }
    return new Response(new Uint8Array([137, 80, 78, 71]), {
      status: 200,
      headers: { "Content-Type": "image/png; charset=binary" },
    })
  })

  const response = await getImage(
    new Request(`http://localhost:3100/api/orlon/images/${id}`),
    { params: Promise.resolve({ path: [id] }) }
  )
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("content-type"), "image/png")
  assert.deepEqual(seen, [`/api/images/${id}`, `/api/images/${id}/image`])
})
