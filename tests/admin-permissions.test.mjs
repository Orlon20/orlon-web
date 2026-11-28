import assert from "node:assert/strict"
import { test } from "node:test"
import {
  ADMIN_PERMISSIONS,
  expandPermissions,
  hasPermission,
  normalizePermissions,
  sectionsFor,
} from "../lib/admin/permissions.ts"

test("permission grants reject unknown values", () => {
  assert.deepEqual(normalizePermissions(["overview.view", "root", "nope"]), [
    "overview.view",
  ])
  assert.deepEqual(normalizePermissions("overview.view"), [])
  assert.equal(ADMIN_PERMISSIONS.length, 9)
})

test("managing a section implies seeing it", () => {
  const expanded = expandPermissions(["accounts.manage", "models.manage"])
  assert.equal(expanded.has("accounts.view"), true)
  assert.equal(expanded.has("models.view"), true)
  assert.equal(hasPermission(["controls.manage"], "controls.view"), true)
  assert.equal(hasPermission(["overview.view"], "controls.view"), false)
})

test("sections mirror the expanded permissions", () => {
  assert.deepEqual(sectionsFor(["accounts.manage", "audit.view"]), {
    overview: false,
    analytics: false,
    accounts: true,
    models: false,
    controls: false,
    audit: true,
  })
})
