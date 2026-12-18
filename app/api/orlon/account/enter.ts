import { accountMfaChallenge } from "@/lib/orlon/mfa-login"
import {
  errorText,
  fail,
  json,
  orlonFetch,
  readBody,
} from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  clearSessionCookie,
  isSecureRequest,
  isValidToken,
  publicUser,
  sessionCookie,
  throttled,
} from "@/lib/orlon/session"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"
import { termsCookie } from "@/lib/orlon/terms"

const USERNAME = /^[A-Za-z0-9._]{3,24}$/
const EMAIL = /^[^@\s]{1,64}@[^@\s]{1,255}$/

/** Sign in or create an account through Orlon's server (same rules as orlon.org). */
export async function enter(request: Request, kind: "login" | "signup") {
  const origin = assertSameOrigin(request)
  if (origin) return fail(403, origin)
  if (throttled(request)) {
    return fail(429, "Too many tries. Wait a few minutes and try again.")
  }
  const rl = await checkRateLimit("RATE_AUTH", `auth:${kind}:${clientNetworkKey(request)}`)
  if (!rl.success) {
    return fail(429, "Too many tries. Wait a few minutes and try again.")
  }

  const body = await readBody(request)
  if (!body) return fail(422, "Something went wrong. Try again.")
  const username = typeof body.username === "string" ? body.username.trim() : ""
  const password = typeof body.password === "string" ? body.password : ""
  if (
    !username ||
    username.length > 320 ||
    !password ||
    password.length > 200
  ) {
    return fail(400, "Enter your username or email and password.")
  }

  const payload: Record<string, string> = { username, password }
  // The web sign-up form mints a Turnstile token; the Worker verifies it before creating an account.
  const turnstile =
    typeof body.turnstile === "string" ? body.turnstile.slice(0, 2048) : ""
  if (kind === "signup" && turnstile) payload.turnstile = turnstile
  if (kind === "signup") {
    if (!USERNAME.test(username)) {
      return fail(
        400,
        "Usernames use 3–24 letters, numbers, dots or underscores."
      )
    }
    if (password.length < 8) {
      return fail(400, "Use at least 8 characters for your password.")
    }
    const email = typeof body.email === "string" ? body.email.trim() : ""
    if (!email || email.length > 320 || !EMAIL.test(email)) {
      return fail(400, "Add your email address to create an account.")
    }
    payload.email = email
  }

  const { reply, data, cookies } = await orlonFetch(
    request,
    `/v1/auth/${kind}`,
    {
      method: "POST",
      body: payload,
    }
  )
  if (!reply)
    return fail(503, "Orlon can't connect right now. Try again.", cookies)
  if (reply.status !== 200) {
    const status = [401, 403, 409, 429, 503].includes(reply.status)
      ? reply.status
      : 400
    return fail(
      status,
      errorText(data, "That didn't work. Try again."),
      cookies
    )
  }

  const user = data.user as Record<string, unknown> | undefined
  if (!isValidToken(data.token) || !user || typeof user.username !== "string") {
    return fail(502, "That didn't work. Try again.", cookies)
  }
  const pending =
    user.verificationRequired === true && user.verificationPending === true
  const account = publicUser(user)

  // A verified account with an authenticator does not receive the session
  // yet. The token waits inside an encrypted, ten-minute cookie until the
  // person proves they still hold the authenticator.
  if (!pending) {
    try {
      const challenge = await accountMfaChallenge(
        request,
        data.token,
        account,
        false
      )
      if (challenge) {
        return json(
          { state: "mfa_required", username: account.username },
          200,
          [...cookies, clearSessionCookie(isSecureRequest(request)), challenge]
        )
      }
    } catch {
      return fail(
        503,
        "Orlon couldn’t finish signing in right now. Try again.",
        cookies
      )
    }
  }

  return json(
    {
      state: pending ? "pending" : "signedIn",
      user: account,
      ...(pending ? { codeSent: data.codeSent === true } : {}),
    },
    200,
    [
      ...cookies,
      sessionCookie(data.token, pending, isSecureRequest(request)),
      termsCookie(),
    ]
  )
}
