// Prompt, anti-sycophancy, adaptive routing, and guest new-chat evaluations.
import assert from "node:assert/strict"
import { register } from "node:module"
import { test } from "node:test"

register("./ts-resolve-hook.mjs", import.meta.url)

const { buildSystemPrompt, buildOrlonInstructions } = await import(
  "../lib/prompt/build.ts"
)
const { CORE, FORMAT } = await import("../lib/prompt/modules.ts")
const { adaptiveDecision } = await import("../lib/orlon-ui/adaptive-router.ts")

test("anti-sycophancy rules are present in both CORE/FORMAT and Orlon worker instructions", () => {
  assert.match(CORE, /Never agree with a user's premise or correction just to be polite/i)
  assert.match(CORE, /stand firm when you are right/i)
  assert.match(FORMAT, /You're right.*You're not wrong/)

  const worker = buildOrlonInstructions({ search: true })
  assert.match(worker, /never agree just to please; stand firm when right/i)
})

test("Orlon worker instructions include Adaptive UI when the request needs an interface", () => {
  const plain = buildOrlonInstructions({ search: false, latest: "build me a tool to size a loan" })
  const withAdaptive = buildOrlonInstructions({
    search: false,
    latest: "build me a tool to size a loan",
    adaptive: true,
  })
  assert.ok(!plain.includes("adaptive-ui"))
  assert.ok(withAdaptive.includes("adaptive-ui"))
})

test("adaptive router catches intelligent/interactive UI requests while keeping code/text out", () => {
  assert.equal(adaptiveDecision("Build me a mini-app for compound interest").offered, true)
  assert.equal(adaptiveDecision("Create an interactive UI to explore sine waves").offered, true)
  assert.equal(adaptiveDecision("Debug this function for compound interest").offered, false)
  assert.equal(adaptiveDecision("Rewrite this email so it sounds warmer").offered, false)
})

test("gallery, callout, and accordion prompt triggers select their Smart UI specs", () => {
  const gallery = buildSystemPrompt({
    messages: [{ role: "user", content: "Show me an image preview gallery of these" }],
  })
  assert.ok(gallery.modules.includes("ui:gallery"))

  const callout = buildSystemPrompt({
    messages: [{ role: "user", content: "Give me the key takeaway and caveat here" }],
  })
  assert.ok(callout.modules.includes("ui:callout"))

  const faq = buildSystemPrompt({
    messages: [{ role: "user", content: "Build an FAQ section for new users" }],
  })
  assert.ok(faq.modules.includes("ui:accordion"))
})

test("triggerNewChat enforces 1-chat limit for guests and clearGuestChatId resets it", async () => {
  const { clearGuestChatId, triggerNewChat: runNewChat } = await import(
    "../lib/chat-store/new-chat.ts"
  )
  const events = []
  const removed = []
  let stored = "guest-1"
  globalThis.window = {
    dispatchEvent: (ev) => events.push(ev.type),
  }
  globalThis.localStorage = {
    getItem: () => stored,
    removeItem: (k) => {
      removed.push(k)
      if (k === "guestChatId") stored = null
    },
  }
  assert.equal(runNewChat({ signedIn: false }), false)
  assert.deepEqual(events, ["orlon:guest-chat-limit"])
  assert.equal(runNewChat({ signedIn: true }), true)
  assert.deepEqual(events, ["orlon:guest-chat-limit", "orlon:new-chat"])
  clearGuestChatId()
  assert.deepEqual(removed, ["guestChatId"])
  assert.equal(runNewChat({ signedIn: false }), true)
  delete globalThis.window
  delete globalThis.localStorage
})
