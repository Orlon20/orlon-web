import assert from "node:assert/strict"
import test from "node:test"
import { CHAT_LANGUAGES, chatCopy, chatLanguage } from "../lib/chat-language.ts"

test("each selectable language has a complete set of chat labels", () => {
  assert.deepEqual(Object.keys(chatCopy), Object.keys(CHAT_LANGUAGES))
  for (const language of Object.keys(CHAT_LANGUAGES)) {
    assert.equal(chatLanguage(language), language)
    assert.deepEqual(Object.keys(chatCopy[language]).sort(), Object.keys(chatCopy.en).sort())
    assert.ok(Object.values(chatCopy[language]).every((value) => value.trim()))
    if (language !== "en") assert.notEqual(chatCopy[language].send, chatCopy.en.send)
  }
})

test("missing, stale and inherited language keys fall back to English", () => {
  for (const value of ["", "xx", "__proto__", "constructor"]) {
    assert.equal(chatLanguage(value), "en")
  }
})
