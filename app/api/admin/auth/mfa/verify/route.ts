import {
  authJson,
  gateFailure,
  setAdminSession,
} from "@/lib/admin/auth-response"
import { getAdminGate } from "@/lib/admin/identity"
import {
  checkAttempt,
  clearFailures,
  clientIp,
  delay,
  noteFailure,
} from "@/lib/admin/rate-limit"
import { sameOrigin } from "@/lib/admin/request"
import { createAdminSession, readAdminSession } from "@/lib/admin/session-store"
import { appendAudit } from "@/lib/admin/store"
import { verifyAdminMfaCode } from "@/lib/admin/verify"
import { isSecureRequest } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return authJson({ error: "Open the admin console to continue." }, 403)
  }
  const gate = await getAdminGate(request)
  if (gate.state === "ok") {
    return authJson({ ok: true })
  }
  // mfa_setup is allowed through: the page may have rendered from a newer
  // read than this POST (or the account authenticator was enrolled a moment
  // ago). Verification still requires a real enrolled authenticator, so this
  // cannot bypass the second factor.
  if (gate.state !== "mfa_required" && gate.state !== "mfa_setup") {
    const failure = gateFailure(gate)
    if (failure) return authJson(failure.body, failure.status)
  }
  if (!gate.user) {
    return authJson({ error: "Sign in with your Orlon account first." }, 401)
  }

  const ip = clientIp(request.headers)
  const key = `mfa-verify:${ip}:${gate.user.created}`
  const limit = checkAttempt(key)
  if (limit.blocked) {
    return authJson(
      { error: "Too many attempts. Wait a few minutes and try again." },
      429
    )
  }

  const body = (await request.json().catch(() => null)) as {
    code?: unknown
    recovery?: unknown
  } | null
  const code = typeof body?.code === "string" ? body.code.trim() : ""
  const recovery =
    body?.recovery === true || code.replace(/[^A-Za-z0-9]/g, "").length > 7

  const result = await verifyAdminMfaCode(
    String(gate.user.created),
    code,
    recovery
  )

  if (!result.ok) {
    const wait = noteFailure(key)
    if (wait) await delay(wait)
    await appendAudit({
      actorId: String(gate.user.created),
      actorUsername: gate.user.username,
      action: "auth.mfa.failed",
      detail: { reason: result.reason, recovery },
    }).catch(() => undefined)
    return authJson(
      {
        code: `admin_mfa_${result.reason}`,
        error:
          result.reason === "not_enrolled"
            ? "Set up an authenticator before signing in."
            : result.reason === "replayed"
              ? "That code was already used. Wait for the next one."
              : recovery
                ? "That recovery code didn’t match. Try another one."
                : "That code didn’t match. Check your device’s automatic time setting, or use a recovery code.",
      },
      result.reason === "not_enrolled" ? 409 : 401
    )
  }

  clearFailures(key)
  const userAgent = request.headers.get("user-agent") || ""
  const { token } = await createAdminSession(
    String(gate.user.created),
    gate.user.username,
    userAgent
  )
  // Do not send the browser into a loop if the session store did not make
  // the record readable. This is the one case where a clear error is better
  // than a page that looks signed in but keeps returning to MFA.
  let stored = false
  for (let attempt = 0; attempt < 3 && !stored; attempt++) {
    if (attempt)
      await new Promise((resolve) => setTimeout(resolve, 80 * attempt))
    stored = Boolean(await readAdminSession(token, userAgent))
  }
  if (!stored) {
    return authJson(
      {
        error:
          "The console session couldn’t be saved. Try again, or use another browser.",
        code: "admin_session_failed",
      },
      503
    )
  }
  await appendAudit({
    actorId: String(gate.user.created),
    actorUsername: gate.user.username,
    action: recovery ? "auth.mfa.recovery" : "auth.mfa.verified",
  }).catch(() => undefined)

  return setAdminSession(authJson({ ok: true }), token, isSecureRequest(request))
}
