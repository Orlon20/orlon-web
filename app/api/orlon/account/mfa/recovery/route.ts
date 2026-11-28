import {
  checkAttempt,
  clearFailures,
  clientIp,
  delay,
  noteFailure,
} from "@/lib/admin/rate-limit"
import {
  replaceAccountRecoveryCodes,
  verifyAccountMfaCode,
} from "@/lib/orlon/account-security"
import { json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

/** Replace recovery codes after proving possession of the authenticator. */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return json({ error: origin }, 403)

  const session = await getSession(request)
  if (session.state === "unsure") {
    return json({ error: "Orlon couldn’t check your account." }, 503)
  }
  if (session.state !== "signedIn") {
    return json({ error: "Sign in to manage recovery codes." }, 401)
  }
  const created = session.user.created
  if (!created) {
    return json(
      { error: "Two-factor authentication isn’t available for this account." },
      422
    )
  }

  const ip = clientIp(request.headers)
  const key = `account-mfa-recovery:${ip}:${created}`
  const limit = checkAttempt(key)
  if (limit.blocked) {
    return json(
      { error: "Too many attempts. Wait a few minutes and try again." },
      429
    )
  }

  const body = await readBody(request, 2000)
  const code = typeof body?.code === "string" ? body.code.trim() : ""
  if (!code) return json({ error: "Enter a code to continue." }, 422)

  try {
    const verified = await verifyAccountMfaCode(String(created), code)
    if (!verified.ok) {
      const wait = noteFailure(key)
      if (wait) await delay(wait)
      return json(
        {
          error:
            verified.reason === "replayed"
              ? "That code was already used. Wait for the next one."
              : "That code didn’t match. Try the current one or a recovery code.",
        },
        401
      )
    }
    const recoveryCodes = await replaceAccountRecoveryCodes(String(created))
    if (!recoveryCodes) {
      return json(
        {
          error: "Two-factor authentication isn’t turned on for this account.",
        },
        409
      )
    }
    clearFailures(key)
    return json({ ok: true, recoveryCodes })
  } catch {
    return json(
      { error: "New recovery codes couldn’t be created. Try again." },
      503
    )
  }
}
