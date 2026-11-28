import {
  checkAttempt,
  clearFailures,
  clientIp,
  delay,
  noteFailure,
} from "@/lib/admin/rate-limit"
import {
  clearPendingMfaCookie,
  clearTrustedDeviceCookie,
  disableAccountMfa,
  verifyAccountMfaCode,
} from "@/lib/orlon/account-security"
import { json, readBody } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  getSession,
  isSecureRequest,
} from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return json({ error: origin }, 403)

  const session = await getSession(request)
  if (session.state === "unsure") {
    return json({ error: "Orlon couldn’t check your account." }, 503)
  }
  if (session.state !== "signedIn") {
    return json({ error: "Sign in to change two-factor authentication." }, 401)
  }
  const created = session.user.created
  if (!created) {
    return json(
      { error: "Two-factor authentication isn’t available for this account." },
      422
    )
  }

  const ip = clientIp(request.headers)
  const key = `account-mfa-disable:${ip}:${created}`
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
    await disableAccountMfa(String(created))
    clearFailures(key)
    return json({ ok: true }, 200, [
      clearPendingMfaCookie(isSecureRequest(request)),
      clearTrustedDeviceCookie(isSecureRequest(request)),
    ])
  } catch {
    return json(
      { error: "Two-factor authentication couldn’t be turned off. Try again." },
      503
    )
  }
}
