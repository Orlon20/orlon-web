import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"

const secret = Buffer.alloc(32, 7).toString("base64")
process.env.ORLON_ADMIN_SECRET = secret
const root = await mkdtemp(path.join(tmpdir(), "orlon-admin-"))
process.env.ORLON_ADMIN_DATA_DIR = root

const { base32Encode, otpauthUrl, totpCode, verifyTotp } = await import(
  "../lib/admin/mfa.ts"
)
const {
  appendAudit,
  createMfaEnrollment,
  finishMfaEnrollment,
  getGrant,
  listGrants,
  mfaState,
  pendingMfaSecret,
  readAudit,
  removeGrant,
  replaceRecoveryCodes,
  setGrant,
  verifyRecoveryForAdmin,
  verifyTotpForAdmin,
} = await import("../lib/admin/store.ts")

const asciiSecret = base32Encode(Buffer.from("12345678901234567890", "utf8"))

test("TOTP matches the RFC 6238 SHA-1 vectors", () => {
  assert.equal(totpCode(asciiSecret, Math.floor(59_000 / 30_000)), "287082")
  assert.equal(
    totpCode(asciiSecret, Math.floor(1_111_111_109_000 / 30_000)),
    "081804"
  )
  assert.equal(
    totpCode(asciiSecret, Math.floor(1_111_111_111_000 / 30_000)),
    "050471"
  )
  assert.equal(
    totpCode(asciiSecret, Math.floor(1_234_567_890_000 / 30_000)),
    "005924"
  )
  assert.equal(
    totpCode(asciiSecret, Math.floor(2_000_000_000_000 / 30_000)),
    "279037"
  )
  assert.ok(verifyTotp(asciiSecret, "287082", 59_000).valid)
  assert.equal(verifyTotp(asciiSecret, "000000", 59_000).valid, false)
  assert.match(otpauthUrl(asciiSecret, "owner"), /otpauth:\/\/totp\//)
})

test("MFA enrollment, replay protection and recovery codes", async () => {
  const id = "1700000000001"
  const enrollment = await createMfaEnrollment(id)
  assert.equal(await pendingMfaSecret(id), enrollment.secret)
  const now = Date.now()
  const step = Math.floor(now / 30_000)
  const code = totpCode(enrollment.secret, step)
  const ok = verifyTotp(enrollment.secret, code, now)
  assert.equal(ok.valid, true)
  const recovery = await finishMfaEnrollment(id, ok.step)
  assert.equal(recovery?.length, 10)
  assert.equal((await mfaState(id)).enrolled, true)
  assert.equal((await mfaState(id)).recoveryRemaining, 10)

  const used = await verifyTotpForAdmin(id, code, now)
  assert.equal(used.ok, false)
  assert.equal(used.reason, "replayed")

  const nextCode = totpCode(enrollment.secret, step + 1)
  const fresh = await verifyTotpForAdmin(id, nextCode, now + 30_000)
  assert.equal(fresh.ok, true)

  const firstRecovery = recovery[0]
  const consumed = await verifyRecoveryForAdmin(id, firstRecovery)
  assert.equal(consumed.ok, true)
  assert.equal((await mfaState(id)).recoveryRemaining, 9)
  const again = await verifyRecoveryForAdmin(id, firstRecovery)
  assert.equal(again.ok, false)

  const replaced = await replaceRecoveryCodes(id)
  assert.equal(replaced.length, 10)
  assert.equal((await mfaState(id)).recoveryRemaining, 10)
})

test("access grants are stored and removed without inventing identities", async () => {
  const id = "1700000000002"
  const grant = await setGrant({
    id,
    username: "helper",
    name: "Helper",
    email: "helper@example.com",
    permissions: ["overview.view", "accounts.manage"],
    grantedBy: "owner",
  })
  assert.deepEqual(grant.permissions, ["overview.view", "accounts.manage"])
  assert.equal((await getGrant(id))?.username, "helper")
  assert.equal((await listGrants()).length, 1)
  await removeGrant(id)
  assert.equal(await getGrant(id), null)
})

test("the security log is hash-chained and detects edits", async () => {
  await appendAudit({
    actorId: "1700000000003",
    actorUsername: "owner",
    action: "test.started",
    detail: { count: 1 },
  })
  await appendAudit({
    actorId: "1700000000003",
    actorUsername: "owner",
    action: "test.finished",
  })
  const clean = await readAudit()
  assert.equal(clean.verified, true)
  assert.equal(clean.total >= 2, true)
  assert.equal(clean.entries[0].action, "test.finished")
  assert.equal(clean.entries[0].prevHash, clean.entries[1].hash)

  const file = path.join(root, "audit.jsonl")
  const lines = (await readFile(file, "utf8")).trim().split("\n")
  const tampered = JSON.parse(lines[0])
  tampered.action = "test.changed"
  lines[0] = JSON.stringify(tampered)
  await writeFile(file, `${lines.join("\n")}\n`)
  const broken = await readAudit()
  assert.equal(broken.verified, false)
  assert.equal(broken.brokenAt, 1)
  await assert.rejects(
    appendAudit({
      actorId: "1700000000003",
      actorUsername: "owner",
      action: "test.after-tamper",
    })
  )
})

test.after(async () => {
  await rm(root, { recursive: true, force: true })
})

test("the console accepts the account authenticator when it has no separate one", async () => {
  const id = "1700000000099"
  const { createAccountMfaEnrollment, finishAccountMfaEnrollment } =
    await import("../lib/orlon/account-security.ts")
  const { verifyAdminMfaCode } = await import("../lib/admin/verify.ts")
  const enrollment = await createAccountMfaEnrollment(id, "account-owner")
  const now = Date.now()
  const step = Math.floor(now / 30_000)
  await finishAccountMfaEnrollment(
    id,
    verifyTotp(enrollment.secret, totpCode(enrollment.secret, step), now).step
  )
  const result = await verifyAdminMfaCode(
    id,
    totpCode(enrollment.secret, step + 1)
  )
  assert.equal(result.ok, true)
})

test("either an admin or an account authenticator opens the console", async () => {
  const id = "1700000000110"
  const { createAccountMfaEnrollment, finishAccountMfaEnrollment } =
    await import("../lib/orlon/account-security.ts")
  const { verifyAdminMfaCode } = await import("../lib/admin/verify.ts")

  const account = await createAccountMfaEnrollment(id, "dual-owner")
  const accountStep = Math.floor(Date.now() / 30_000)
  await finishAccountMfaEnrollment(
    id,
    verifyTotp(account.secret, totpCode(account.secret, accountStep)).step
  )

  const admin = await createMfaEnrollment(id)
  const adminStep = Math.floor(Date.now() / 30_000) + 2
  await finishMfaEnrollment(
    id,
    verifyTotp(admin.secret, totpCode(admin.secret, adminStep)).step
  )

  // A code from the account authenticator is accepted even though this
  // console also has its own, different enrollment.
  const viaAccount = await verifyAdminMfaCode(
    id,
    totpCode(account.secret, accountStep + 1)
  )
  assert.equal(viaAccount.ok, true)
})
