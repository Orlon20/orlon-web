import { verifyTotp } from "@/lib/admin/mfa"
import {
  checkAttempt,
  clearFailures,
  clientIp,
  delay,
  noteFailure,
} from "@/lib/admin/rate-limit"
import {
  finishAccountMfaEnrollment,
  pendingAccountMfaSecret,
} from "@/lib/orlon/account-security"
import { json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return json({ error: origin }, 403)

  const session = await getSession(request)
  if (session.state === "unsure") {
    return json({ error: "Orlon couldn’t check your account." }, 503)
  }
  if (session.state !== "signedIn") {
    return json({ error: "Sign in to set up two-factor authentication." }, 401)
  }
  const created = session.user.created
  if (!created) {
    return json(
      { error: "Two-factor authentication isn’t available for this account." },
      422
    )
  }

  const ip = clientIp(request.headers)
  const key = `account-mfa-enable:${ip}:${created}`
  const limit = checkAttempt(key)
  if (limit.blocked) {
    return json(
      { error: "Too many attempts. Wait a few minutes and try again." },
      429
    )
  }

  const body = await readBody(request, 2000)
  const code = typeof body?.code === "string" ? body.code.trim() : ""
  if (!/^[0-9]{6}$/.test(code)) {
    return json({ error: "Enter the six-digit code." }, 422)
  }

  try {
    const secret = await pendingAccountMfaSecret(String(created))
    if (!secret) {
      return json(
        { error: "That setup expired. Start again to get a new key." },
        400
      )
    }
    const verified = verifyTotp(secret, code)
    if (!verified.valid) {
      const wait = noteFailure(key)
      if (wait) await delay(wait)
      return json(
        {
          error:
            "That code didn’t match. Check the authenticator and try again.",
        },
        400
      )
    }
    const recoveryCodes = await finishAccountMfaEnrollment(
      String(created),
      verified.step
    )
    if (!recoveryCodes) {
      return json(
        { error: "That setup expired. Start again to get a new key." },
        400
      )
    }
    clearFailures(key)
    return json({ ok: true, recoveryCodes })
  } catch {
    return json(
      { error: "Two-factor authentication couldn’t be saved. Try again." },
      503
    )
  }
}
