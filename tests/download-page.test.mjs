// The download page must name real files with real numbers.
import assert from "node:assert/strict"
import { readFileSync, statSync } from "node:fs"
import { test } from "node:test"

const root = new URL("../", import.meta.url)
const read = (path) => readFileSync(new URL(path, root), "utf8")

test("the Android size on the page matches the served APK", () => {
  const source = read("lib/android-app.ts")
  const declared = Number(source.match(/sizeBytes:\s*(\d+)/)[1])
  const href = source.match(/href:\s*"([^"]+)"/)[1]
  const actual = statSync(new URL(`public${href}`, root)).size
  assert.equal(declared, actual)
})

test("the page is listed for search engines", () => {
  assert.match(read("lib/seo.ts"), /path: "\/landing"/)
})

test("no marketing link points at the retired /home landing", () => {
  for (const file of [
    "components/marketing/site-chrome.tsx",
    "lib/orlon-code-handoff.ts",
    "app/landing/download-view.tsx",
  ]) {
    assert.doesNotMatch(read(file), /["']\/home[#"']/, file)
  }
})

test("the account menus link to the download page", () => {
  const menu = read("app/components/layout/account/sidebar-account.tsx")
  assert.equal(menu.match(/href="\/landing"/g)?.length, 2)
})

test("the old /download address redirects to /landing", () => {
  assert.match(read("app/download/page.tsx"), /permanentRedirect\("\/landing"\)/)
})
