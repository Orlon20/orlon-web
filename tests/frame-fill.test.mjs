// A full page shown in the Canvas pane lays out from its own <body>, like a
// browser window; answer widgets keep the measured #root wrapper.
import assert from "node:assert/strict"
import { test } from "node:test"

const { buildFrameDocument } = await import("../lib/orlon-ui/sandbox/frame.ts")

const page = `<!doctype html><html><head><style>body{display:flex;justify-content:center}</style></head><body><button>Hi</button></body></html>`

test("fill mode puts the page straight in <body>, filling the frame", () => {
  const doc = buildFrameDocument({ html: page, css: "body{display:flex;justify-content:center}", themeVars: "", fill: true })
  assert.match(doc, /<body>\s*<button>Hi<\/button>/)
  assert.doesNotMatch(doc, /<div id="root">/)
  assert.match(doc, /html,body\{height:100%;overflow:auto\}/)
})

test("answer widgets keep the measured wrapper", () => {
  const doc = buildFrameDocument({ html: page, themeVars: "" })
  assert.match(doc, /<div id="root"><button>Hi<\/button><\/div>/)
})

test("the frame script never throws without a wrapper", () => {
  const doc = buildFrameDocument({ html: page, themeVars: "", fill: true })
  assert.match(doc, /var rootEl=document\.getElementById\("root"\);\s*if\(rootEl&&typeof ResizeObserver!=="undefined"\)/)
})
