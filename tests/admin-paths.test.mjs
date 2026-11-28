import assert from "node:assert/strict"
import { test } from "node:test"
import { adminPath } from "../lib/admin/paths.ts"

test("console paths stay inside the fixed API", () => {
  assert.equal(adminPath(["stats"]), "/stats")
  assert.equal(adminPath(["users"]), "/users")
  assert.equal(adminPath(["user", "alice", "plan"]), "/user/alice/plan")
  assert.equal(adminPath(["usage", "reset-user"]), "/usage/reset-user")
  assert.equal(adminPath(["code", "models"]), "/code/models")
})

test("path traversal and empty paths are rejected", () => {
  assert.equal(adminPath([]), null)
  assert.equal(adminPath([".."]), null)
  assert.equal(adminPath(["stats", "..", "secret"]), null)
  assert.equal(adminPath(["%2e%2e"]), null)
  assert.equal(adminPath(["a/b"]), null)
  assert.equal(adminPath(["space key"]), null)
  assert.equal(adminPath(Array.from({ length: 9 }, () => "x")), null)
})
