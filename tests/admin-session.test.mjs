import assert from "node:assert/strict"
import { test } from "node:test"

const {
  adminSessionCount,
  createAdminSession,
  deleteAdminSession,
  deleteSessionsForAdmin,
  readAdminSession,
  rotateAdminSession,
} = await import("../lib/admin/session-store.ts")

test("an admin session survives a read and is bound to the browser", async () => {
  const { token, session } = await createAdminSession(
    "1700000000101",
    "owner",
    "Browser A"
  )
  const found = await readAdminSession(token, "Browser A")
  assert.equal(found?.session.adminId, session.adminId)
  assert.equal(await readAdminSession(token, "Browser B"), null)
  // A wrong browser must not be able to delete the real session.
  assert.equal(
    (await readAdminSession(token, "Browser A"))?.session.username,
    "owner"
  )
  await deleteAdminSession(token)
  assert.equal(await readAdminSession(token, "Browser A"), null)
})

test("rotating an admin session invalidates the old token", async () => {
  const id = "1700000000102"
  const first = await createAdminSession(id, "owner", "Browser A")
  const second = await rotateAdminSession(first.token, id, "owner", "Browser A")
  assert.equal(await readAdminSession(first.token, "Browser A"), null)
  assert.equal(
    (await readAdminSession(second.token, "Browser A"))?.session.adminId,
    id
  )
  await deleteSessionsForAdmin(id)
  assert.equal(await readAdminSession(second.token, "Browser A"), null)
})

test("session count follows creates and deletes", async () => {
  const before = await adminSessionCount()
  const { token } = await createAdminSession(
    "1700000000103",
    "owner",
    "Browser A"
  )
  assert.equal(await adminSessionCount(), before + 1)
  await deleteAdminSession(token)
  assert.equal(await adminSessionCount(), before)
})
