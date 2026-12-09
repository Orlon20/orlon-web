import assert from "node:assert/strict"
import { test } from "node:test"

const { shouldRedirectToComposer } = await import("../lib/chat/type-anywhere.ts")

const el = (matches) => ({ closest: (sel) => (matches && sel.includes(matches) ? {} : null) })
const key = (k, extra = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, target: el(null), ...extra })

test("plain letters typed on the page go to the composer", () => {
  assert.equal(shouldRedirectToComposer(key("h")), true)
  assert.equal(shouldRedirectToComposer(key("?")), true)
})

test("shortcuts, navigation and button keys stay where they are", () => {
  assert.equal(shouldRedirectToComposer(key("k", { metaKey: true })), false)
  assert.equal(shouldRedirectToComposer(key("c", { ctrlKey: true })), false)
  assert.equal(shouldRedirectToComposer(key(" ")), false)
  assert.equal(shouldRedirectToComposer(key("Enter")), false)
  assert.equal(shouldRedirectToComposer(key("ArrowDown")), false)
  assert.equal(shouldRedirectToComposer(key("a", { isComposing: true })), false)
})

test("typing inside fields, dialogs and menus is never taken", () => {
  assert.equal(shouldRedirectToComposer(key("a", { target: el("input") })), false)
  assert.equal(shouldRedirectToComposer(key("a", { target: el("[role='dialog']") })), false)
  assert.equal(shouldRedirectToComposer(key("a", { target: el("[role='menu']") })), false)
})
