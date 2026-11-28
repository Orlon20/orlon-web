import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"

process.env.ORLON_MFA_SECRET = Buffer.alloc(32, 9).toString("base64")
const root = await mkdtemp(path.join(tmpdir(), "orlon-account-security-"))
process.env.ORLON_ACCOUNT_DATA_DIR = root

const { totpCode } = await import("../lib/admin/mfa.ts")
const {
  accountMfaStatus,
  accountOtpauthUrl,
  createAccountMfaEnrollment,
  disableAccountMfa,
  finishAccountMfaEnrollment,
  isTrustedDevice,
  pendingMfaCookie,
  readPendingMfa,
  replaceAccountRecoveryCodes,
  trustedDeviceCookie,
  verifyAccountMfaCode,
} = await import("../lib/orlon/account-security.ts")

const id = "1700000000099"
const user = {
  username: "mfa-user",
  created: 1700000000099,
  name: null,
  email: null,
  plan: "free",
  planStatus: "free",
  planUntil: null,
  planSource: null,
  planLapsed: null,
  verified: true,
  membershipEmailVerificationAvailable: false,
  membershipEmailVerified: false,
}

test("account MFA enrollment, replay protection and recovery codes", async () => {
  assert.equal((await accountMfaStatus(id)).enrolled, false)
  const { secret } = await createAccountMfaEnrollment(id, user.username)
  assert.ok(secret.length >= 32)
  assert.match(accountOtpauthUrl(secret, user.username), /^otpauth:\/\/totp\//)
  assert.match(accountOtpauthUrl(secret, user.username), /issuer=Orlon/)

  const now = Date.now()
  const step = Math.floor(now / 30_000)
  const code = totpCode(secret, step)
  const recovery = await finishAccountMfaEnrollment(id, step)
  assert.equal(recovery?.length, 10)
  assert.equal((await accountMfaStatus(id)).enrolled, true)
  assert.equal((await accountMfaStatus(id)).recoveryRemaining, 10)

  const replayed = await verifyAccountMfaCode(id, code)
  assert.equal(replayed.ok, false)
  assert.equal(replayed.reason, "replayed")

  const freshCode = totpCode(secret, step + 1)
  assert.equal((await verifyAccountMfaCode(id, freshCode)).ok, true)

  const recoveryCode = recovery[0]
  assert.equal((await verifyAccountMfaCode(id, recoveryCode)).ok, true)
  assert.equal((await verifyAccountMfaCode(id, recoveryCode)).ok, false)
  assert.equal((await accountMfaStatus(id)).recoveryRemaining, 9)

  const replaced = await replaceAccountRecoveryCodes(id)
  assert.equal(replaced?.length, 10)
  assert.equal((await accountMfaStatus(id)).recoveryRemaining, 10)

  await disableAccountMfa(id)
  assert.equal((await accountMfaStatus(id)).enrolled, false)
})

test("pending sign-in and trusted-browser cookies are encrypted and scoped", async () => {
  const pending = await pendingMfaCookie({
    id,
    username: user.username,
    token: "a".repeat(40),
    user,
    pending: false,
  })
  const value = pending.split(";")[0].split("=")[1]
  assert.equal(decodeURIComponent(value).includes("a".repeat(40)), false)

  const request = new Request("http://localhost/", {
    headers: { cookie: pending.split(";")[0] },
  })
  const challenge = await readPendingMfa(request)
  assert.equal(challenge?.id, id)
  assert.equal(challenge?.user.username, user.username)

  const trust = await trustedDeviceCookie(id, 1_700_000_000_000)
  const trustRequest = new Request("http://localhost/", {
    headers: { cookie: trust.split(";")[0] },
  })
  assert.equal(await isTrustedDevice(trustRequest, id, 1_700_000_000_000), true)
  assert.equal(
    await isTrustedDevice(trustRequest, id, 1_700_000_000_001),
    false
  )
  assert.equal(
    await isTrustedDevice(trustRequest, "other", 1_700_000_000_000),
    false
  )
})

test.after(async () => {
  await rm(root, { recursive: true, force: true })
})

test("parallel setup requests reuse one enrollment secret", async () => {
  const parallelId = "1700000000100"
  const [first, second] = await Promise.all([
    createAccountMfaEnrollment(parallelId, "parallel-user"),
    createAccountMfaEnrollment(parallelId, "parallel-user"),
  ])
  assert.ok(first.secret.length >= 32)
  assert.equal(first.secret, second.secret)
})
