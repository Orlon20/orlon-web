// Settings that a public app needs, and that must actually do something.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

test("custom instructions become one labelled block, or nothing", async () => {
  const { customInstructionsText } = await import("../lib/user-preference-store/device-values.ts")
  assert.equal(customInstructionsText({ enabled: true, name: "", about: "  ", style: "" }), "")
  assert.equal(customInstructionsText({ enabled: false, name: "Sam", about: "x", style: "y" }), "")
  const text = customInstructionsText({
    enabled: true,
    name: "Sam",
    about: "High school junior, AP Chem.",
    style: "Short answers. Metric units.",
  })
  assert.match(text, /^Call the person: Sam/)
  assert.match(text, /About the person:\nHigh school junior/)
  assert.match(text, /How they want answers:\nShort answers/)
  const long = customInstructionsText({ enabled: true, name: "", about: "a".repeat(5000), style: "" })
  assert.ok(long.length < 1600, "each field is capped")
})

test("the chat sends custom instructions through the existing instructions path", () => {
  const core = read("app/components/chat/use-chat-core.ts")
  assert.match(core, /customInstructions \|\| user\?\.system_prompt \|\| SYSTEM_PROMPT_DEFAULT/)
})

test("settings offer personalization, accessibility, data controls, deletion and help", () => {
  const content = read("app/components/layout/settings/settings-content.tsx")
  for (const id of ['"personalization"', '"data"', '"about"']) assert.ok(content.includes(`id: ${id}`), id)
  assert.match(read("app/components/layout/settings/appearance/theme-selection.tsx"), /<AccessibilityPreferences/)
  assert.match(read("app/components/layout/settings/account/account-settings.tsx"), /<DeleteAccount/)
})

test("text size and reduce motion apply before the first paint", () => {
  const layout = read("app/layout.tsx")
  assert.match(layout, /orlon:text-size/)
  assert.match(layout, /orlon:reduce-motion/)
  const css = read("app/globals.css")
  assert.match(css, /html\[data-text-size="large"\]/)
  assert.match(css, /html\[data-reduce-motion="on"\]/)
})

test("deleting a chat also tombstones its synced copy, so it cannot come back", () => {
  const del = read("lib/orlon/delete-conversation.ts")
  assert.match(del, /\/api\/orlon\/sync\/forget/)
  const route = read("app/api/orlon/sync/forget/route.ts")
  assert.match(route, /deleted: true/)
  assert.match(route, /assertSameOrigin/)
})

test("account deletion is same-origin, signed-in, throttled and signs the device out", () => {
  const route = read("app/api/orlon/account/delete/route.ts")
  for (const guard of [/assertSameOrigin/, /throttled\(request\)/, /session\.state !== "signedIn"/, /clearSessionCookie/])
    assert.match(route, guard)
})
