import {
  authJson,
  gateFailure,
  setAdminSession,
} from "@/lib/admin/auth-response"
import { getAdminGate } from "@/lib/admin/identity"
import { verifyTotp } from "@/lib/admin/mfa"
import {
  checkAttempt,
  clearFailures,
  clientIp,
  delay,
  noteFailure,
} from "@/lib/admin/rate-limit"
import { sameOrigin } from "@/lib/admin/request"
import { createAdminSession, readAdminSession } from "@/lib/admin/session-store"
import {
  appendAudit,
  confirmEnrollmentSecret,
  finishMfaEnrollment,
  pendingMfaSecret,
} from "@/lib/admin/store"
import { accountMfaStatus } from "@/lib/orlon/account-security"
import { isSecureRequest } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return authJson({ error: "Open the admin console to continue." }, 403)
  }
  const gate = await getAdminGate(request)
  if (gate.state !== "mfa_setup") {
    const failure = gateFailure(gate)
    if (failure) return authJson(failure.body, failure.status)
    return authJson({ error: "The authenticator is already set up." }, 409)
  }
  if (!gate.user) {
    return authJson({ error: "Sign in with your Orlon account first." }, 401)
  }
  if ((await accountMfaStatus(String(gate.user.created))).enrolled) {
    return authJson(
      {
        error: "Use the authenticator already set up on your Orlon account.",
        code: "use_account_mfa",
      },
      409
    )
  }

  const ip = clientIp(request.headers)
  const key = `mfa-enable:${ip}:${gate.user.created}`
  const limit = checkAttempt(key)
  if (limit.blocked) {
    return authJson(
      { error: "Too many attempts. Wait a few minutes and try again." },
      429
    )
  }

  const body = (await request.json().catch(() => null)) as {
    code?: unknown
  } | null
  const code = typeof body?.code === "string" ? body.code.trim() : ""
  const secret = await pendingMfaSecret(String(gate.user.created))
  if (!secret) {
    return authJson(
      { error: "That setup expired. Start the authenticator setup again." },
      400
    )
  }

  const verified = verifyTotp(secret, code)
  if (!verified.valid) {
    const wait = noteFailure(key)
    if (wait) await delay(wait)
    await appendAudit({
      actorId: String(gate.user.created),
      actorUsername: gate.user.username,
      action: "mfa.setup.failed",
    }).catch(() => undefined)
    return authJson(
      {
        error: "That code didn’t match. Check the authenticator and try again.",
      },
      400
    )
  }

  const confirmed = await confirmEnrollmentSecret(String(gate.user.created))
  if (!confirmed) {
    return authJson(
      { error: "That setup expired. Start the authenticator setup again." },
      400
    )
  }

  try {
    await appendAudit({
      actorId: String(gate.user.created),
      actorUsername: gate.user.username,
      action: "mfa.setup.verified",
    })
  } catch {
    return authJson(
      { error: "The security log is unavailable. Try again shortly." },
      503
    )
  }

  const recoveryCodes = await finishMfaEnrollment(
    String(gate.user.created),
    verified.step
  )
  if (!recoveryCodes) {
    return authJson(
      { error: "The authenticator could not be saved. Try again." },
      500
    )
  }

  clearFailures(key)
  const userAgent = request.headers.get("user-agent") || ""
  const { token } = await createAdminSession(
    String(gate.user.created),
    gate.user.username,
    userAgent
  )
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
    action: "mfa.enrolled",
    detail: { recoveryCodes: recoveryCodes.length },
  }).catch(() => undefined)

  return setAdminSession(authJson({ ok: true, recoveryCodes }), token)
}
