import assert from "node:assert/strict"
import test from "node:test"
import { CHAT_LANGUAGES, chatCopy, chatLanguage } from "../lib/chat-language.ts"
import { chatControls } from "../lib/chat-controls-copy.ts"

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

test("each locale ships localized composer, chat menu and settings copy", () => {
  assert.deepEqual(Object.keys(chatControls), Object.keys(CHAT_LANGUAGES))
  for (const [locale, controls] of Object.entries(chatControls)) {
    assert.deepEqual(Object.keys(controls), Object.keys(chatControls.en))
    assert.ok(Object.values(controls).flat().every((text) => text.trim()))
    if (locale === "en") continue
    for (const key of ["verify", "renameChat", "deleteChat", "voice", "writing"]) {
      assert.notEqual(controls[key], chatControls.en[key], `${locale}: ${key}`)
    }
    for (const key of ["enter", "paste", "suggestions", "tools", "keyboard", "openSidebar", "previews"]) {
      assert.equal(controls[key].length, 2)
      assert.notEqual(controls[key][0], chatControls.en[key][0], `${locale}: ${key} label`)
      assert.notEqual(controls[key][1], chatControls.en[key][1], `${locale}: ${key} description`)
    }
  }
})
