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
  throttled,
} from "@/lib/orlon/session"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"

const EMAIL = /^[^@\s]{1,64}@[^@\s]{1,255}$/

/**
 * Link a Ko-fi payment email that differs from the account email, so Ko-fi
 * memberships are matched to the right account. `{ action: "send", email }`
 * then `{ action: "check", code }`. Ownership is proven by the emailed code.
 */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return fail(403, origin)
  if (throttled(request))
    return fail(429, "Too many tries. Wait a few minutes.")
  const rl = await checkRateLimit(
    "RATE_AUTH",
    `billing:${clientNetworkKey(request)}`
  )
  if (!rl.success) return fail(429, "Too many tries. Wait a few minutes.")
  const session = await getSession(request)
  if (session.state !== "signedIn")
    return fail(401, "Sign in to link a Ko-fi email.")

  const body = await readBody(request, 2000)
  const action = body?.action
  // Limit both sending and checking per account: a guessed code would link
  // someone else's payment email to this account. The per-IP brake above
  // alone is not enough for a signed-in attacker.
  const perAccount = await checkRateLimit(
    "RATE_AUTH",
    `billing-email:${String(action)}:${session.user.username}`
  )
  if (!perAccount.success)
    return fail(429, "Too many tries. Wait a few minutes.")
  if (action === "send") {
    if (!session.user.membershipEmailVerificationAvailable)
      return fail(403, "Linking a payment email isn't available for this account.")
    const email = typeof body?.email === "string" ? body.email.trim() : ""
    if (!EMAIL.test(email)) return fail(400, "Enter your Ko-fi payment email.")
    const { reply, data } = await orlonFetch(
      request,
      "/v1/auth/billing-email/send",
      {
        method: "POST",
        token: session.token,
        body: { email },
      }
    )
    if (!reply) return fail(503, "Orlon can't connect right now. Try again.")
    if (!reply.ok)
      return fail(
        reply.status === 429 ? 429 : 400,
        errorText(data, "Couldn't send a code.")
      )
    return json({ ok: true })
  }
  if (action === "check") {
    const code = typeof body?.code === "string" ? body.code.trim() : ""
    if (!/^[0-9]{6}$/.test(code)) return fail(400, "Enter the six-digit code.")
    const { reply, data } = await orlonFetch(
      request,
      "/v1/auth/billing-email/check",
      {
        method: "POST",
        token: session.token,
        body: { code },
      }
    )
    if (!reply) return fail(503, "Orlon can't connect right now. Try again.")
    if (!reply.ok)
      return fail(
        reply.status === 429 ? 429 : 400,
        errorText(data, "That code didn't work.")
      )
    forgetSession(session.token)
    return json({ ok: true })
  }
  return fail(400, "Something went wrong. Try again.")
}
