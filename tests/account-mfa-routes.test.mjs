import assert from "node:assert/strict"
import { createHash, randomBytes } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"

const secret = Buffer.alloc(32, 11).toString("base64")
const root = await mkdtemp(path.join(tmpdir(), "orlon-mfa-routes-"))
process.env.CSRF_SECRET = "route-test-csrf-secret"
process.env.ORLON_MFA_SECRET = secret
process.env.ORLON_ACCOUNT_DATA_DIR = root
process.env.ORLON_ADMIN_DATA_DIR = root
process.env.ORLON_API_BASE_URL = "http://orlon.test"

const TOKEN = "a".repeat(48)
const USER = {
  username: "route-user",
  created: 1700000000123,
  name: "Route User",
  email: "route@example.com",
  plan: "free",
  planStatus: "free",
  planUntil: null,
  planSource: null,
  planLapsed: null,
  verified: true,
  membershipEmailVerificationAvailable: false,
  membershipEmailVerified: false,
}

process.env.ORLON_ADMIN_OWNER = String(USER.created)

// The app talks to Orlon's API; answer just the two calls this flow needs.
let meCalls = 0
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url)
  const headers = new Headers(init.headers)
  if (url.pathname === "/v1/auth/login") {
    return Response.json({ token: TOKEN, user: USER })
  }
  if (url.pathname === "/v1/auth/me") {
    meCalls += 1
    if (headers.get("authorization") !== `Bearer ${TOKEN}`) {
      return Response.json({ error: "unauthorized" }, { status: 401 })
    }
    return Response.json({ user: USER })
  }
  return Response.json({ error: "not found" }, { status: 404 })
}

const { totpCode } = await import("../lib/admin/mfa.ts")
const login = await import("../app/api/orlon/account/login/route.ts")
const logout = await import("../app/api/orlon/account/logout/route.ts")
const status = await import("../app/api/orlon/account/mfa/route.ts")
const setup = await import("../app/api/orlon/account/mfa/setup/route.ts")
const enable = await import("../app/api/orlon/account/mfa/enable/route.ts")
const verify = await import("../app/api/orlon/account/mfa/verify/route.ts")
const verifyAdmin = await import("../app/api/admin/auth/mfa/verify/route.ts")
const recovery = await import("../app/api/orlon/account/mfa/recovery/route.ts")
const disable = await import("../app/api/orlon/account/mfa/disable/route.ts")
const challenge = await import(
  "../app/api/orlon/account/mfa/challenge/route.ts"
)

const ORIGIN = "http://localhost:3000"
const raw = randomBytes(16).toString("hex")
const csrf = `${raw}:${createHash("sha256").update(`${raw}route-test-csrf-secret`).digest("hex")}`

function cookiesFrom(response) {
  const lines =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : []
  return lines.map((line) => {
    const [pair] = line.split(";")
    const index = pair.indexOf("=")
    return {
      name: pair.slice(0, index),
      value: pair.slice(index + 1),
      expired: /max-age=0/i.test(line),
    }
  })
}

function apply(jar, response) {
  for (const cookie of cookiesFrom(response)) {
    if (cookie.expired) delete jar[cookie.name]
    else jar[cookie.name] = cookie.value
  }
}

function request(pathname, { method = "GET", body, jar = {} } = {}) {
  const cookie = [
    `csrf_token=${encodeURIComponent(csrf)}`,
    ...Object.entries(jar).map(([name, value]) => `${name}=${value}`),
  ].join("; ")
  const headers = new Headers({
    origin: ORIGIN,
    "sec-fetch-site": "same-origin",
    "x-csrf-token": csrf,
    cookie,
  })
  if (body !== undefined) headers.set("content-type", "application/json")
  return new Request(`${ORIGIN}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

test("sign-in pauses for MFA, accepts TOTP, trusts a browser and falls back to recovery codes", async () => {
  const jar = {}

  // First sign-in, before 2FA exists.
  const first = await login.POST(
    request("/api/orlon/account/login", {
      method: "POST",
      body: { username: USER.username, password: "correct horse battery" },
      jar,
    })
  )
  assert.equal(first.status, 200)
  const firstBody = await first.json()
  assert.equal(firstBody.state, "signedIn")
  apply(jar, first)
  assert.ok(jar.orlon_session)
  assert.ok(!jar.orlon_mfa_pending)

  const before = await status.GET(request("/api/orlon/account/mfa", { jar }))
  assert.equal(before.status, 200)
  const beforeBody = await before.json()
  assert.equal(beforeBody.enrolled, false)

  const started = await setup.POST(
    request("/api/orlon/account/mfa/setup", { method: "POST", jar })
  )
  assert.equal(started.status, 200)
  const setupBody = await started.json()
  assert.match(setupBody.uri, /^otpauth:\/\/totp\//)
  assert.match(setupBody.uri, /issuer=Orlon/)

  const step = Math.floor(Date.now() / 30_000)
  const enabled = await enable.POST(
    request("/api/orlon/account/mfa/enable", {
      method: "POST",
      body: { code: totpCode(setupBody.secret, step) },
      jar,
    })
  )
  assert.equal(enabled.status, 200)
  const enabledBody = await enabled.json()
  assert.equal(enabledBody.recoveryCodes.length, 10)

  const after = await status.GET(request("/api/orlon/account/mfa", { jar }))
  assert.equal((await after.json()).enrolled, true)

  // Sign out, then sign in again: the session must stop at the code step.
  const out = await logout.POST(
    request("/api/orlon/account/logout", { method: "POST", jar })
  )
  apply(jar, out)
  assert.equal(jar.orlon_session, undefined)

  const paused = await login.POST(
    request("/api/orlon/account/login", {
      method: "POST",
      body: { username: USER.username, password: "correct horse battery" },
      jar,
    })
  )
  assert.equal(paused.status, 200)
  const pausedBody = await paused.json()
  assert.equal(pausedBody.state, "mfa_required")
  apply(jar, paused)
  assert.ok(jar.orlon_mfa_pending)
  assert.equal(jar.orlon_session, undefined)

  const pending = await challenge.GET(
    request("/api/orlon/account/mfa/challenge", { jar })
  )
  assert.equal((await pending.json()).pending, true)

  const wrong = await verify.POST(
    request("/api/orlon/account/mfa/verify", {
      method: "POST",
      body: { code: "000000", remember: false },
      jar,
    })
  )
  assert.equal(wrong.status, 401)

  const accepted = await verify.POST(
    request("/api/orlon/account/mfa/verify", {
      method: "POST",
      body: { code: totpCode(setupBody.secret, step + 1), remember: true },
      jar,
    })
  )
  assert.equal(accepted.status, 200)
  assert.equal((await accepted.json()).state, "signedIn")
  apply(jar, accepted)
  assert.ok(jar.orlon_session)
  assert.ok(jar.orlon_mfa_trust)
  assert.equal(jar.orlon_mfa_pending, undefined)
  // The same code that finished account MFA also opens the console for an
  // owner with no separate admin authenticator.
  assert.ok(jar.orlon_admin_session)

  // A remembered browser skips the authenticator step.
  const outTrusted = await logout.POST(
    request("/api/orlon/account/logout", { method: "POST", jar })
  )
  apply(jar, outTrusted)
  const trusted = await login.POST(
    request("/api/orlon/account/login", {
      method: "POST",
      body: { username: USER.username, password: "correct horse battery" },
      jar,
    })
  )
  assert.equal((await trusted.json()).state, "signedIn")
  apply(jar, trusted)
  assert.ok(jar.orlon_session)

  // A remembered account session still needs its separate console sign-in.
  const consoleJar = { orlon_session: jar.orlon_session }
  const consoleProof = (code, recovery = false) => verifyAdmin.POST(
    request("/api/admin/auth/mfa/verify", {
      method: "POST", body: { code, recovery }, jar: consoleJar,
    })
  )
  const invalidAdminCode = await consoleProof("12345")
  assert.equal(invalidAdminCode.status, 401)
  assert.equal((await invalidAdminCode.json()).code, "admin_mfa_invalid")
  assert.equal(cookiesFrom(invalidAdminCode).length, 0)

  const replayedAdminCode = await consoleProof(totpCode(setupBody.secret, step + 1))
  assert.equal(replayedAdminCode.status, 401)
  assert.equal((await replayedAdminCode.json()).code, "admin_mfa_replayed")

  const recoveredConsole = await consoleProof(enabledBody.recoveryCodes[2], true)
  assert.equal(recoveredConsole.status, 200)
  apply(consoleJar, recoveredConsole)
  assert.ok(consoleJar.orlon_admin_session)

  // Recovery codes also finish a sign-in on a browser that is not trusted.
  const untrusted = {}
  const pausedAgain = await login.POST(
    request("/api/orlon/account/login", {
      method: "POST",
      body: { username: USER.username, password: "correct horse battery" },
      jar: untrusted,
    })
  )
  assert.equal((await pausedAgain.json()).state, "mfa_required")
  apply(untrusted, pausedAgain)
  const recovered = await verify.POST(
    request("/api/orlon/account/mfa/verify", {
      method: "POST",
      body: { code: enabledBody.recoveryCodes[0], remember: false },
      jar: untrusted,
    })
  )
  assert.equal(recovered.status, 200)
  apply(untrusted, recovered)
  assert.ok(untrusted.orlon_session)

  // New recovery codes require a fresh proof; use another saved code.
  const replaced = await recovery.POST(
    request("/api/orlon/account/mfa/recovery", {
      method: "POST",
      body: { code: enabledBody.recoveryCodes[1] },
      jar: untrusted,
    })
  )
  assert.equal(replaced.status, 200)
  const replacementCodes = (await replaced.json()).recoveryCodes
  assert.equal(replacementCodes.length, 10)

  const disabled = await disable.POST(
    request("/api/orlon/account/mfa/disable", {
      method: "POST",
      body: { code: replacementCodes[0] },
      jar: untrusted,
    })
  )
  assert.equal(disabled.status, 200)

  const finalStatus = await status.GET(
    request("/api/orlon/account/mfa", { jar: untrusted })
  )
  assert.equal((await finalStatus.json()).enrolled, false)

  const finalLogin = await login.POST(
    request("/api/orlon/account/login", {
      method: "POST",
      body: { username: USER.username, password: "correct horse battery" },
      jar: {},
    })
  )
  assert.equal((await finalLogin.json()).state, "signedIn")
  assert.ok(meCalls > 0)
})

test.after(async () => {
  await rm(root, { recursive: true, force: true })
})
