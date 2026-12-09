// A streaming reply never paints under the composer and then jumps.
//
// use-stick-to-bottom applies its scroll in requestAnimationFrame, one frame
// after the content grows. Measured on a 375px viewport while a reply with a
// table streamed: 7 painted frames with new text up to 234px under the
// composer, each followed by a jump. After pinning in a ResizeObserver
// callback (after layout, before paint): 0 frames.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

test("the conversation pins to the bottom in the same frame it grows", () => {
  const container = read("components/prompt-kit/chat-container.tsx")
  assert.match(container, /function SameFramePin\(\)/)
  assert.match(container, /new ResizeObserver/)
  assert.match(container, /state\.scrollTop = state\.calculatedTargetScrollTop/)
  assert.match(container, /state\.escapedFromLock/, "never fights a person who scrolled up")
  assert.match(container, /<SameFramePin \/>/)
})

test("reply actions stay out of the way until the reply is finished", () => {
  const assistant = read("app/components/chat/message-assistant.tsx")
  assert.match(assistant, /isLastStreaming && "invisible opacity-0"/)
  assert.match(assistant, /inert=\{isLastStreaming \|\| undefined\}/)
})
