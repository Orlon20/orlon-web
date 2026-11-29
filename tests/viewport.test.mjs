// Mobile keyboard state: the pure state machine behind data-keyboard on
// <html>. These sequences mirror real devices (Android Chrome/Brave/Samsung
// resize; iOS pans), so regressions show up without a phone.
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)
const { nextKeyboardState } = await import("../lib/viewport.ts")

const run = (events, start = "closed") =>
  events.reduce((state, e) => nextKeyboardState(state, e), start)
const focus = { type: "focus", editable: true, touch: true }
const shrink = { type: "resize", shrunk: true, editableFocused: true }
const grow = { type: "resize", shrunk: false, editableFocused: true }

test("focusing a field on a touch screen hides layout before the keyboard rises", () => {
  assert.equal(run([focus]), "opening")
  assert.equal(run([focus, shrink]), "open")
})

test("a partial first resize while opening does not flash the layout back", () => {
  // Keyboards animate in; an early resize may not have shrunk enough yet.
  assert.equal(run([focus, grow]), "opening")
  assert.equal(run([focus, grow, shrink]), "open")
})

test("Android back gesture: keyboard hides while the field stays focused", () => {
  assert.equal(run([focus, shrink, grow]), "closed")
})

test("tapping the still-focused field after the back gesture re-opens it", () => {
  const afterBack = run([focus, shrink, grow])
  assert.equal(
    nextKeyboardState(afterBack, { type: "tap-focused", touch: true }),
    "opening"
  )
})

test("blurring, desktop focus and non-text focus keep it closed", () => {
  assert.equal(
    run([
      focus,
      shrink,
      { type: "resize", shrunk: false, editableFocused: false },
    ]),
    "closed"
  )
  assert.equal(run([{ type: "focus", editable: true, touch: false }]), "closed")
  assert.equal(
    run([focus, shrink, { type: "focus", editable: false, touch: true }]),
    "closed"
  )
})

test("browser toolbar resizes without a focused field never count as a keyboard", () => {
  assert.equal(
    run([{ type: "resize", shrunk: true, editableFocused: false }]),
    "closed"
  )
})

test("moving focus between two fields keeps the keyboard open", () => {
  assert.equal(run([focus, shrink, focus]), "open")
})

test("blur keeps the keyboard phase until the viewport actually grows back", () => {
  const open = run([focus, shrink])
  const closing = nextKeyboardState(open, {
    type: "blur",
    shrunk: true,
    editableFocused: false,
  })
  assert.equal(closing, "closing")
  assert.equal(
    nextKeyboardState(closing, {
      type: "resize",
      shrunk: true,
      editableFocused: false,
    }),
    "closing"
  )
  assert.equal(
    nextKeyboardState(closing, {
      type: "resize",
      shrunk: false,
      editableFocused: false,
    }),
    "closed"
  )
})

test("blur before a keyboard arrives closes immediately", () => {
  const opening = run([focus])
  assert.equal(
    nextKeyboardState(opening, {
      type: "blur",
      shrunk: false,
      editableFocused: false,
    }),
    "closed"
  )
})

test("blur while the keyboard is already shrinking finishes the close", () => {
  const opening = run([focus])
  assert.equal(
    nextKeyboardState(opening, {
      type: "blur",
      shrunk: true,
      editableFocused: false,
    }),
    "closing"
  )
})

test("tapping a closing field opens it again", () => {
  assert.equal(
    nextKeyboardState("closing", { type: "tap-focused", touch: true }),
    "opening"
  )
})

test("closing keyboard stays in closing phase until viewport is settled", () => {
  assert.equal(
    run([
      focus,
      shrink,
      { type: "blur", shrunk: true, editableFocused: false },
      { type: "resize", shrunk: false, settled: false, editableFocused: false },
    ]),
    "closing"
  )
  assert.equal(
    run([
      focus,
      shrink,
      { type: "blur", shrunk: true, editableFocused: false },
      { type: "resize", shrunk: false, settled: false, editableFocused: false },
      { type: "resize", shrunk: false, settled: true, editableFocused: false },
    ]),
    "closed"
  )
})
