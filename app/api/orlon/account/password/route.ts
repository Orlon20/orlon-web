import {
  errorText,
  fail,
  json,
  orlonFetch,
  readBody,
} from "@/lib/orlon/route-utils"
import { assertSameOrigin, throttled } from "@/lib/orlon/session"
import { checkRateLimit, clientNetworkKey } from "@/lib/server/rate-limit"

const EMAIL = /^[^@\s]{1,64}@[^@\s]{1,255}$/

/**
 * Password recovery, mirroring orlon.org: `{ action: "forgot", email }` sends
 * a code; `{ action: "reset", email, code, password }` sets a new password.
 * The response never reveals whether an email has an account.
 */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return fail(403, origin)
  if (throttled(request))
    return fail(429, "Too many tries. Wait a few minutes.")
  const rl = await checkRateLimit(
    "RATE_AUTH",
    `password:${clientNetworkKey(request)}`
  )
  if (!rl.success) return fail(429, "Too many tries. Wait a few minutes.")

  const body = await readBody(request, 2000)
  const email = typeof body?.email === "string" ? body.email.trim() : ""
  if (!EMAIL.test(email)) return fail(400, "Enter the email on your account.")

  if (body?.action === "forgot") {
    const { reply } = await orlonFetch(request, "/v1/auth/forgot", {
      method: "POST",
      body: { email },
    })
    if (!reply) return fail(503, "Orlon can't connect right now. Try again.")
    if (reply.status === 429)
      return fail(429, "Too many tries. Wait a few minutes.")
    return json({ ok: true })
  }
  if (body?.action === "reset") {
    const code = typeof body.code === "string" ? body.code.trim() : ""
    const password = typeof body.password === "string" ? body.password : ""
    if (!/^[0-9]{6}$/.test(code)) return fail(400, "Enter the six-digit code.")
    if (password.length < 8 || password.length > 200)
      return fail(400, "Use a password of 8 to 200 characters.")
    const { reply, data } = await orlonFetch(request, "/v1/auth/reset", {
      method: "POST",
      body: { email, code, password },
    })
    if (!reply) return fail(503, "Orlon can't connect right now. Try again.")
    if (!reply.ok)
      return fail(
        reply.status === 429 ? 429 : 400,
        errorText(data, "That code didn't work.")
      )
    return json({ ok: true })
  }
  return fail(400, "Something went wrong. Try again.")
}
