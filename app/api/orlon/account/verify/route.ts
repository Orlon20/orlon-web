import {
  errorText,
  fail,
  json,
  orlonFetch,
  readBody,
} from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  forgetSession,
  getSession,
  isSecureRequest,
  isValidToken,
  publicUser,
  sessionCookie,
  sessionToken,
  throttled,
} from "@/lib/orlon/session"
import { termsCookie } from "@/lib/orlon/terms"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"

/** Email verification after sign-up: `{ action: "send" }` or `{ action: "check", code }`. */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return fail(403, origin)
  if (throttled(request)) {
    return fail(429, "Too many tries. Wait a few minutes and try again.")
  }
  const rl = await checkRateLimit(
    "RATE_AUTH",
    `verify:${clientNetworkKey(request)}`
  )
  if (!rl.success) {
    return fail(429, "Too many tries. Wait a few minutes and try again.")
  }
  const token = sessionToken(request)
  if (!token) return fail(401, "Sign in again to verify your email.")

  const body = await readBody(request, 2000)
  const action = body?.action
  const code = typeof body?.code === "string" ? body.code.trim() : ""
  if (action !== "send" && action !== "check") {
    return fail(400, "Something went wrong. Try again.")
  }
  if (action === "check" && !/^[0-9]{6}$/.test(code)) {
    return fail(400, "Enter the six-digit code.")
  }

  const { reply, data, cookies } = await orlonFetch(
    request,
    action === "send" ? "/v1/auth/verify/send" : "/v1/auth/verify/check",
    { method: "POST", token, body: action === "check" ? { code } : {} }
  )
  if (!reply)
    return fail(503, "Orlon can't connect right now. Try again.", cookies)
  if (!reply.ok) {
    return fail(
      [400, 401, 403, 429].includes(reply.status) ? reply.status : 502,
      errorText(data, "That didn't work. Try again."),
      cookies
    )
  }
  if (action === "send") {
    return json({ ok: true, retryAfter: data.retryAfter ?? null }, 200, cookies)
  }

  forgetSession(token)
  const user = data.user as Record<string, unknown> | undefined
  if (isValidToken(data.token) && user && typeof user.username === "string") {
    return json({ state: "signedIn", user: publicUser(user) }, 200, [
      ...cookies,
      sessionCookie(data.token, false, isSecureRequest(request)),
      termsCookie(),
    ])
  }
  // Verifying an email on an account that was already signed in (for
  // example, to claim a waiting Ko-fi payment) keeps the same session. Read
  // back the updated account instead of requiring a new token.
  const fresh = await getSession(request, { fresh: true })
  if (fresh.state === "signedIn") {
    return json({ state: "signedIn", user: fresh.user }, 200, [
      ...cookies,
      termsCookie(),
    ])
  }
  return fail(502, "Sign in again to finish verifying.", cookies)
}
