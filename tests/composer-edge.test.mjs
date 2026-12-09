// The conversation and composer edges must not paint the page background.
//
// A flat `--background` strip cannot match an animated theme: aurora, nebula
// and tide drift a gradient wash above the shell's own background, so any
// element that covers part of the page with the flat colour shows as a
// rectangular seam. These tests keep the fix in place: edges are cut with a
// mask, which removes content instead of covering the page.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

const dock = read("app/components/chat-input/composer-dock.tsx")
const conversation = read("app/components/chat/conversation.tsx")
const chat = read("app/components/chat/chat.tsx")
const css = read("app/globals.css")

test("the composer dock paints nothing above the composer", () => {
  // The old seam: a 24px `from-background` gradient at `bottom-full`.
  assert.doesNotMatch(dock, /from-background/)
  assert.doesNotMatch(dock, /bg-gradient-to-t/)
  assert.doesNotMatch(dock, /bottom-full/)
})

test("the dock no longer takes a fade prop", () => {
  assert.doesNotMatch(dock, /fade\?:/)
  assert.doesNotMatch(chat, /fade=\{/)
})

test("the conversation does not cover the header with a flat band", () => {
  // Two stacked `h-app-header bg-background` strips used to sit over the top
  // of the scroll area, over a transparent header.
  assert.doesNotMatch(conversation, /h-app-header bg-background/)
})

test("the scroll viewport fades its own edges with a mask", () => {
  assert.match(conversation, /orlon-conversation-fade/)
  const rule = css.slice(css.indexOf(".orlon-conversation-fade"))
  assert.match(rule.slice(0, 900), /mask-image:\s*linear-gradient/)
  // The fade must clear the app header at the top and the composer at the
  // bottom, using the same token the header is sized from.
  assert.match(rule.slice(0, 900), /var\(--spacing-app-header\)/)
  // An eased fade into the composer: solid until a few rem from the bottom.
  assert.match(rule.slice(0, 900), /#000 calc\(100% - \d+(\.\d+)?rem\)/)
})

test("the mask works without the webkit prefix", () => {
  const rule = css.slice(css.indexOf(".orlon-conversation-fade"))
  const body = rule.slice(0, rule.indexOf("}") + 1)
  assert.match(body, /[^-]mask-image:/)
})

test("the mask is not a gradient of the page colour", () => {
  // A mask may only use black/transparent stops; painting --background here
  // would reintroduce exactly the seam this replaced.
  const rule = css.slice(css.indexOf(".orlon-conversation-fade"))
  const body = rule.slice(0, rule.indexOf("}") + 1)
  assert.doesNotMatch(body, /var\(--background\)/)
  assert.doesNotMatch(body, /#0000|rgba\(/)
})
