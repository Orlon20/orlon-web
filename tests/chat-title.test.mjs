import assert from "node:assert/strict"
import { test } from "node:test"
import { CHAT_TITLE_MAX, cleanChatTitle } from "../lib/chat-title.ts"

test("a long first message fits the chat title limit", () => {
  const title = cleanChatTitle("word ".repeat(200))
  assert.ok(Array.from(title).length > 0)
  assert.ok(Array.from(title).length <= CHAT_TITLE_MAX)
  assert.ok(!title.includes("\n"))
  assert.ok(!title.endsWith(" "))
})

test("newlines and runs of spaces collapse to one line", () => {
  assert.equal(
    cleanChatTitle("  First line\n\nSecond   line  "),
    "First line Second line"
  )
})

test("the cut never splits an emoji", () => {
  const title = cleanChatTitle("x".repeat(CHAT_TITLE_MAX - 1) + "😀 and more")
  assert.equal(Array.from(title).length, CHAT_TITLE_MAX)
  assert.ok(title.endsWith("😀"))
})

test("missing or blank titles fall back", () => {
  assert.equal(cleanChatTitle(undefined), "New Chat")
  assert.equal(cleanChatTitle(null), "New Chat")
  assert.equal(cleanChatTitle(" \n\t "), "New Chat")
})

test("a new chat is named by its subject, not the request around it", async () => {
  const { titleFromMessage } = await import("../lib/chat-title.ts")
  for (const [message, title] of [
    ["can u check my emails", "Check my emails"],
    ["generate a image of a dog", "Image of a dog"],
    ["hey, can you please generate a picture of the moon", "Picture of the moon"],
    ["Help me write onboarding emails", "Write onboarding emails"],
    ["Hello", "Hello"],
    ["hey!", "Hey!"],
    ["iPhone battery tips", "iPhone battery tips"],
    ["Fix my login page. It breaks on Safari and here is the code", "Fix my login page"],
    ["", "New Chat"],
  ]) assert.equal(titleFromMessage(message), title, message)
  const long = titleFromMessage("explain " + "something ".repeat(30))
  assert.ok(Array.from(long).length <= 61 && long.endsWith("…"))
})
