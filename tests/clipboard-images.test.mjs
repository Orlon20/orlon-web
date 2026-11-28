import assert from "node:assert/strict"
import { test } from "node:test"
import {
  clipboardImages,
  preparePastedImages,
} from "../app/components/chat-input/clipboard-images.ts"

const file = (name, type, content = "image") =>
  new File([content], name, { type })

test("clipboard files win over item wrappers and keep every image", () => {
  const first = file("image.png", "image/png", "one")
  const second = file("image.png", "image/png", "two")
  const data = {
    files: [first, second],
    items: [{ kind: "file", type: "image/png", getAsFile: () => first }],
  }
  assert.deepEqual(clipboardImages(data), [first, second])
})

test("items are used when a browser only exposes the item list", () => {
  const image = file("photo.jpg", "image/jpeg")
  const data = {
    files: [],
    items: [
      { kind: "file", type: "image/jpeg", getAsFile: () => image },
      { kind: "string", type: "text/plain", getAsFile: () => null },
    ],
  }
  assert.deepEqual(clipboardImages(data), [image])
})

test("a file with an image name but no MIME type is still an image", () => {
  const image = file("photo.webp", "")
  assert.deepEqual(clipboardImages({ files: [image], items: [] }), [image])
})

test("pasted images get distinct, readable names", () => {
  const prepared = preparePastedImages([
    file("image.png", "image/png", "one"),
    file("image.png", "image/png", "two"),
    file("holiday.jpg", "image/jpeg", "three"),
  ])
  assert.match(prepared[0].name, /^pasted-image-\d+-1\.png$/)
  assert.match(prepared[1].name, /^pasted-image-\d+-2\.png$/)
  assert.equal(prepared[2].name, "holiday.jpg")
  assert.equal(new Set(prepared.map((entry) => entry.name)).size, 3)
})

test("text-only clipboards are left to the browser", () => {
  assert.deepEqual(
    clipboardImages({
      files: [new File(["hello"], "notes.txt", { type: "text/plain" })],
      items: [],
    }),
    []
  )
})
