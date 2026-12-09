import assert from "node:assert/strict"
import { test } from "node:test"
import {
  convertFromApiFormat,
  convertToApiFormat,
  defaultPreferences,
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

test("the keyboard preference stays on the device", () => {
  // It is a property of this keyboard, not the account, so it must never be
  // sent to the shared preferences endpoint.
  assert.deepEqual(convertToApiFormat({ dismissKeyboardAfterSend: false }), {})
  assert.deepEqual(
    convertToApiFormat({ dismissKeyboardAfterSend: false, layout: "sidebar" }),
    { layout: "sidebar" }
  )
})
