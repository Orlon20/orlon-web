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
