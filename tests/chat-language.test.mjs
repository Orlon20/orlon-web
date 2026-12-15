import assert from "node:assert/strict"
import test from "node:test"
import { CHAT_LANGUAGES, chatCopy, chatLanguage } from "../lib/chat-language.ts"
import { chatControls } from "../lib/chat-controls-copy.ts"
import { chatSharedCopy } from "../lib/chat-shared-copy.ts"
import { settingsCopy } from "../lib/settings-copy.ts"
import { settingsAppearanceCopy } from "../lib/settings-appearance-copy.ts"
import { ACCENTS, THEMES } from "../lib/theme.ts"
import { readFileSync } from "node:fs"

test("each Settings locale covers the navigation and guest panels", () => {
  function shape(value) {
    if (typeof value === "function") return shape(value("Orlon Plus"))
    if (typeof value === "string") {
      assert.ok(value.trim())
      return "text"
    }
    if (Array.isArray(value)) return value.map(shape)
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, shape(entry)]))
  }

  assert.deepEqual(Object.keys(settingsCopy), Object.keys(CHAT_LANGUAGES))
  for (const [language, copy] of Object.entries(settingsCopy)) {
    assert.deepEqual(shape(copy), shape(settingsCopy.en))
    if (language !== "en") {
      assert.notEqual(copy.close, settingsCopy.en.close)
      assert.notEqual(copy.textSize[0], settingsCopy.en.textSize[0])
    }
  }
  assert.equal(settingsCopy.es.sections.appearance[0], "Apariencia")
})

test("localized theme and accent labels cover every saved option ID", () => {
  assert.deepEqual(Object.keys(settingsAppearanceCopy), Object.keys(CHAT_LANGUAGES).filter((language) => language !== "en"))
  for (const { themes, accents } of Object.values(settingsAppearanceCopy)) {
    assert.deepEqual(Object.keys(themes).sort(), THEMES.map(({ id }) => id).sort())
    assert.deepEqual(Object.keys(accents).sort(), ACCENTS.map(({ id }) => id).sort())
    for (const { id, hint } of THEMES) {
      assert.ok(themes[id][0].trim() && themes[id][1].trim())
      assert.notEqual(themes[id][1], hint)
    }
    assert.ok(Object.values(accents).every((label) => label.trim()))
  }
})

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

test("shared navigation and message actions are available in each locale", () => {
  assert.deepEqual(Object.keys(chatSharedCopy), Object.keys(CHAT_LANGUAGES))
  for (const [locale, labels] of Object.entries(chatSharedCopy)) {
    assert.deepEqual(Object.keys(labels), Object.keys(chatSharedCopy.en))
    assert.ok(Object.values(labels).every((label) => label.trim()))
    if (locale !== "en") assert.notEqual(labels.edit, chatSharedCopy.en.edit)
  }
  assert.equal(chatSharedCopy.es.more, "Más")
  assert.equal(chatSharedCopy.fr.read, "Lire à voix haute")
})

test("the edit-last-message shortcut does not depend on a translated label", () => {
  const read = (name) => readFileSync(new URL(`../app/components/${name}`, import.meta.url), "utf8")
  assert.match(read("chat-input/chat-input.tsx"), /button\[data-edit-message\]:not\(:disabled\)/)
  assert.match(read("chat/message-user.tsx"), /data-edit-message=\{isEditing \? undefined : ""\}/)
})
