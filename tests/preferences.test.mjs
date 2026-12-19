import assert from "node:assert/strict"
import { test } from "node:test"
import {
  convertFromApiFormat,
  convertToApiFormat,
  defaultPreferences,
  preferencesStorageKey,
  sanitizeLocalPreferences,
} from "../lib/user-preference-store/utils.ts"

test("the keyboard dismisses by default and respects an explicit opt-out", () => {
  assert.equal(defaultPreferences.dismissKeyboardAfterSend, true)
  assert.equal(
    convertFromApiFormat({}).dismissKeyboardAfterSend,
    true,
    "an older row without a choice uses the default"
  )
  assert.equal(
    convertFromApiFormat({ dismiss_keyboard_after_send: false })
      .dismissKeyboardAfterSend,
    false
  )
})

test("local preference fallbacks are account-scoped and validated", () => {
  assert.equal(preferencesStorageKey("user-1"), "user-preferences:user-1")
  assert.equal(preferencesStorageKey(null), "user-preferences")
  assert.equal(preferencesStorageKey(undefined), "user-preferences")

  const fallback = {
    ...defaultPreferences,
    layout: "sidebar",
    hiddenModels: ["keep-me"],
  }
  const invalid = sanitizeLocalPreferences(
    { layout: "bogus", hiddenModels: 123, theme: "not-a-theme", accent: "red" },
    fallback
  )
  assert.equal(invalid.layout, "sidebar")
  assert.deepEqual(invalid.hiddenModels, ["keep-me"])
  assert.equal(invalid.theme, undefined)
  assert.equal(invalid.accent, undefined)

  const valid = sanitizeLocalPreferences(
    {
      layout: "sidebar",
      promptSuggestions: false,
      hiddenModels: ["one", 2, "two", "x".repeat(161)],
      theme: "paper",
      accent: "blue",
    },
    defaultPreferences
  )
  assert.equal(valid.layout, "sidebar")
  assert.equal(valid.promptSuggestions, false)
  assert.deepEqual(valid.hiddenModels, ["one", "two"])
  assert.equal(valid.theme, "paper")
  assert.equal(valid.accent, "blue")
  assert.deepEqual(sanitizeLocalPreferences("broken", fallback), fallback)
})

test("the keyboard preference stays on the device", () => {
  // It is a property of this keyboard, not the account, so it must never be
  // sent to the shared preferences endpoint.
  assert.deepEqual(convertToApiFormat({ dismissKeyboardAfterSend: false }), {})
  assert.deepEqual(
    convertToApiFormat({ dismissKeyboardAfterSend: false, layout: "sidebar" }),
    { layout: "sidebar" }
  )
})
