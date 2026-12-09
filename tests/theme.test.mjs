import assert from "node:assert/strict"
import { test } from "node:test"
import {
  ACCENT_IDS,
  DEFAULT_ACCENT,
  DEFAULT_THEME,
  getThemeStorageKey,
  isAccentId,
  isLightTheme,
  isThemeId,
  THEME_IDS,
  THEMES,
  themeSeedScript,
} from "../lib/theme.ts"

test("theme ids keep saved light/dark choices and include the designed set", () => {
  assert.deepEqual(
    [...THEME_IDS],
    [
      "system",
      "light",
      "dark",
      "amoled",
      "midnight",
      "nord",
      "forest",
      "mocha",
      "paper",
      "aurora",
      "nebula",
      "tide",
      "christmas",
    ]
  )
  assert.equal(DEFAULT_THEME, "dark")
  assert.equal(
    THEMES.find((theme) => theme.id === DEFAULT_THEME)?.name,
    "Graphite"
  )
  assert.ok(isThemeId("light"))
  assert.ok(isThemeId("paper"))
  assert.ok(isThemeId("christmas"))
  assert.equal(THEMES.find((theme) => theme.id === "christmas")?.animated, true)
  assert.ok(!isThemeId("unknown"))
})

test("only Porcelain and Paper are light for canvases and widgets", () => {
  assert.equal(isLightTheme("light"), true)
  assert.equal(isLightTheme("paper"), true)
  for (const id of ["dark", "amoled", "midnight", "nord", "forest", "mocha", "christmas"]) {
    assert.equal(isLightTheme(id), false)
  }
})

test("accents keep neutral as the default and reject unknown ids", () => {
  assert.deepEqual(
    [...ACCENT_IDS],
    ["neutral", "blue", "purple", "green", "cyan", "amber", "rose"]
  )
  assert.equal(DEFAULT_ACCENT, "neutral")
  assert.ok(isAccentId("blue"))
  assert.ok(!isAccentId("red"))
})

test("signed-in themes are stored per account; guests keep the shared key", () => {
  assert.equal(getThemeStorageKey(undefined), "theme")
  assert.equal(getThemeStorageKey("guest", true), "theme")
  assert.equal(getThemeStorageKey("user-1", false), "orlon-theme:user-1")
  assert.equal(getThemeStorageKey("user-1"), "orlon-theme:user-1")
})

test("the seed writes a validated key and theme before next-themes runs", () => {
  const script = themeSeedScript("orlon-theme:user-1", "paper")
  assert.match(script, /localStorage\.setItem\("orlon-theme:user-1","paper"\)/)
  assert.match(script, /catch/)

  // A hostile storage key stays a single string literal when it runs.
  const hostile = 'x");globalThis.__seedBreakout = true;//'
  const store = new Map()
  globalThis.localStorage = {
    setItem(key, value) {
      store.set(key, value)
    },
  }
  try {
    new Function(themeSeedScript(hostile, "dark"))()
  } finally {
    delete globalThis.localStorage
  }
  assert.equal(store.get(hostile), "dark")
  assert.equal(globalThis.__seedBreakout, undefined)
})
