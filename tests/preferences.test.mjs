import assert from "node:assert/strict"
import { test } from "node:test"
import {
  convertFromApiFormat,
  convertToApiFormat,
  defaultPreferences,
} from "../lib/user-preference-store/utils.ts"

test("the keyboard preference is off by default and survives older storage", () => {
  assert.equal(defaultPreferences.dismissKeyboardAfterSend, false)
  assert.equal(
    convertFromApiFormat({}).dismissKeyboardAfterSend,
    false,
    "an older row keeps the keyboard open"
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
