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
import { createAdminSession } from "@/lib/admin/session-store"
import {
  appendAudit,
  verifyRecoveryForAdmin,
  verifyTotpForAdmin,
} from "@/lib/admin/store"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return authJson({ error: "Open the admin console to continue." }, 403)
  }
  const gate = await getAdminGate(request)
  if (gate.state === "ok") {
    return authJson({ ok: true })
  }
  if (gate.state === "mfa_setup") {
    return authJson(
      { error: "Set up your authenticator before signing in." },
      409
    )
  }
  if (gate.state !== "mfa_required") {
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

  const result = recovery
    ? await verifyRecoveryForAdmin(String(gate.user.created), code)
    : await verifyTotpForAdmin(String(gate.user.created), code)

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
        error:
          result.reason === "replayed"
            ? "That code was already used. Wait for the next one."
            : recovery
              ? "That recovery code didn’t match. Try another one."
              : "That code didn’t match. Try the current one.",
      },
      401
    )
  }

  clearFailures(key)
  const { token } = createAdminSession(
    String(gate.user.created),
    gate.user.username,
    request.headers.get("user-agent") || ""
  )
  await appendAudit({
    actorId: String(gate.user.created),
    actorUsername: gate.user.username,
    action: recovery ? "auth.mfa.recovery" : "auth.mfa.verified",
  }).catch(() => undefined)

  return setAdminSession(authJson({ ok: true }), token)
}
