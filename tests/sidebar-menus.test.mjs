// The chat and project menus close before they open a dialog or start a
// rename. Their items cancel the click (it must not reach the row), which also
// cancelled the menu's own close: on a phone the menu stayed open on top of the
// delete confirmation.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

for (const [file, actions] of [
  ["app/components/layout/sidebar/sidebar-item-menu.tsx", ["onStartEditing()", "setIsMoveOpen(true)", "setIsDeleteDialogOpen(true)"]],
  ["app/components/layout/sidebar/sidebar-project-menu.tsx", ["onStartEditing()", "setIsDeleteDialogOpen(true)"]],
]) {
  test(`${file.split("/").pop()} closes the menu before a dialog or rename`, () => {
    const source = read(file)
    assert.match(source, /open=\{menuOpen\}\s*onOpenChange=\{changeMenu\}/)
    for (const action of actions) {
      assert.ok(source.includes(`changeMenu(false)\n              ${action}`), action)
    }
  })
}
