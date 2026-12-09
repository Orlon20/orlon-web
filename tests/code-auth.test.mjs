import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import test from "node:test"
import {
  consumeCodeAuthCode,
  issueCodeAuthCode,
  pkceChallengeFor,
  validateBrowserAuthParams,
} from "../lib/orlon/code-auth.ts"

const SAMPLE_USER = {
  username: "john",
  created: 1700000000000,
  name: "John",
  email: "john@example.com",
  image: null,
  plan: "pro",
  planStatus: "active",
  planUntil: null,
  planSource: "owner",
  planLapsed: null,
  verified: true,
  membershipEmailVerificationAvailable: false,
  membershipEmailVerified: false,
}

test("PKCE browser auth validates parameters strictly", () => {
  const verifier = randomBytes(32).toString("hex")
  const challenge = pkceChallengeFor(verifier)
  const state = randomBytes(16).toString("hex")

  assert.equal(
    validateBrowserAuthParams({ challenge, state, port: "49152" }).ok,
    true
  )
  assert.equal(
    validateBrowserAuthParams({ challenge: "short", state, port: 49152 }).ok,
    false
  )
  assert.equal(
    validateBrowserAuthParams({ challenge, state, port: 80 }).ok,
    false
  )
})

test("PKCE browser auth issues single-use encrypted code and rejects replay or wrong verifier", async () => {
  process.env.ORLON_MFA_SECRET = randomBytes(32).toString("hex")
  const verifier = randomBytes(32).toString("hex")
  const wrongVerifier = randomBytes(32).toString("hex")
  const challenge = pkceChallengeFor(verifier)

  const code = await issueCodeAuthCode({
    token: "orlon_live_session_token_example_123456",
    user: SAMPLE_USER,
    challenge,
    now: 1_000_000,
  })

  const exchanged = await consumeCodeAuthCode({
    code,
    verifier,
    now: 1_010_000,
  })
  assert.equal(exchanged.ok, true)
  if (exchanged.ok) {
    assert.equal(exchanged.token, "orlon_live_session_token_example_123456")
    assert.equal(exchanged.user.username, "john")
  }

  // Single-use replay must fail immediately
  const replayed = await consumeCodeAuthCode({
    code,
    verifier,
    now: 1_011_000,
  })
  assert.equal(replayed.ok, false)

  // Wrong PKCE verifier must fail and consume the code
  const secondCode = await issueCodeAuthCode({
    token: "orlon_live_session_token_example_654321",
    user: SAMPLE_USER,
    challenge,
    now: 1_000_000,
  })
  const wrongAttempt = await consumeCodeAuthCode({
    code: secondCode,
    verifier: wrongVerifier,
    now: 1_005_000,
  })
  assert.equal(wrongAttempt.ok, false)

  // Expired code must fail
  const thirdCode = await issueCodeAuthCode({
    token: "orlon_live_session_token_example_999999",
    user: SAMPLE_USER,
    challenge,
    now: 1_000_000,
  })
  const expired = await consumeCodeAuthCode({
    code: thirdCode,
    verifier,
    now: 1_200_000,
  })
  assert.equal(expired.ok, false)
})
