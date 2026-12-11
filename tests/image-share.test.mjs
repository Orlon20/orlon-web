import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import { imageBlob } from "../lib/image-file.ts"
import {
  downloadImage,
  downloadNameOf,
  shareImage,
} from "../app/components/images/share-image.ts"

const PNG = "data:image/png;base64,iVBORw0KGgo="
const ROUTE = "/api/orlon/images/0123456789abcdef0123456789abcdef"
const ID = "0123456789abcdef0123456789abcdef"
const original = {
  fetch: globalThis.fetch,
  navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
}

/** Stands in for the page: its CSP refuses fetch() of anything but this site. */
function page({ share, canShare, userAgent = "Chrome", native } = {}) {
  const clicks = []
  const requests = []
  globalThis.fetch = async (src) => {
    requests.push(src)
    if (!String(src).startsWith("/")) throw new TypeError("Failed to fetch")
    return new Response(new Uint8Array([1, 2, 3]), {
      headers: { "Content-Type": "image/webp" },
    })
  }
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { userAgent, share, canShare },
  })
  globalThis.window = { setTimeout: () => 0, ...native }
  globalThis.document = {
    body: { append() {} },
    createElement: () => ({
      click() {
        clicks.push({ href: this.href, download: this.download })
      },
      remove() {},
    }),
  }
  return { clicks, requests }
}

afterEach(() => {
  globalThis.fetch = original.fetch
  if (original.navigator)
    Object.defineProperty(globalThis, "navigator", original.navigator)
  delete globalThis.window
  delete globalThis.document
})

test("an inline picture is read without the network the CSP blocks", async () => {
  const { requests } = page()
  const blob = await imageBlob(PNG)
  assert.equal(blob.type, "image/png")
  assert.equal(blob.size, 8)
  assert.deepEqual(requests, [])
})

test("image/jpg becomes the real type so share sheets accept it", async () => {
  page()
  assert.equal((await imageBlob("data:image/jpg;base64,/9j/")).type, "image/jpeg")
})

test("an error answer is never treated as a picture", async () => {
  page()
  globalThis.fetch = async () => Response.json({ error: "gone" })
  await assert.rejects(imageBlob(ROUTE))
})

test("an inline picture reaches the share sheet as a named file", async () => {
  const shared = []
  page({ canShare: () => true, share: async (data) => shared.push(data) })
  assert.equal(await shareImage({ src: PNG }), "shared")
  assert.equal(shared[0].files[0].name, "orlon-image.png")
  assert.equal(shared[0].files[0].type, "image/png")
})

test("sharing tells closing the sheet, a late tap and no sheet apart", async () => {
  const refuse = (name) => async () => {
    throw new DOMException("no", name)
  }
  page({ canShare: () => true, share: refuse("AbortError") })
  assert.equal(await shareImage({ src: PNG }), "cancelled")
  page({ canShare: () => true, share: refuse("NotAllowedError") })
  assert.equal(await shareImage({ src: PNG }), "retry")
  page()
  assert.equal(await shareImage({ src: PNG }), "unavailable")
})

test("a saved picture always gets the extension of its real type", async () => {
  const { clicks } = page()
  assert.equal(await downloadImage({ src: ROUTE, galleryId: ID }), "saved")
  assert.equal(clicks[0].download, "orlon-01234567.webp")
  assert.match(clicks[0].href, /^blob:/)
  assert.equal(downloadNameOf({ src: PNG }, "image/png"), "orlon-image.png")
})

test("a picture that can't load reports failure instead of saving junk", async () => {
  const { clicks } = page()
  globalThis.fetch = async () => new Response("{}", { status: 404 })
  assert.equal(await downloadImage({ src: `${ROUTE}?gone` }), "failed")
  assert.deepEqual(clicks, [])
})

test("the Android app saves and shares through its native side", async () => {
  const calls = []
  const { clicks } = page({
    userAgent: "Android OrlonAndroid/1.0.5",
    native: {
      __orlonNativeToken: "t",
      OrlonNative: {
        image: (...args) => {
          calls.push(args)
          return true
        },
      },
    },
  })
  assert.equal(await downloadImage({ src: PNG }), "handled")
  assert.equal(await shareImage({ src: PNG }), "shared")
  assert.deepEqual(calls, [
    ["t", "save", "orlon-image.png", "image/png", "iVBORw0KGgo="],
    ["t", "share", "orlon-image.png", "image/png", "iVBORw0KGgo="],
  ])
  assert.deepEqual(clicks, [])
})

test("an older Android app is asked to update, not left silent", async () => {
  page({ userAgent: "Android OrlonAndroid/1.0.4" })
  assert.equal(await downloadImage({ src: PNG }), "update")
  assert.equal(await shareImage({ src: PNG }), "update")
})
