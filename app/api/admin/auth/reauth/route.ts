import {
  authJson,
  gateFailure,
  setAdminSession,
} from "@/lib/admin/auth-response"
import { adminSessionToken, getAdminGate } from "@/lib/admin/identity"
import {
  checkAttempt,
  clearFailures,
  clientIp,
  delay,
  noteFailure,
} from "@/lib/admin/rate-limit"
import { sameOrigin } from "@/lib/admin/request"
import { rotateAdminSession } from "@/lib/admin/session-store"
import { appendAudit } from "@/lib/admin/store"
import { verifyAdminMfaCode } from "@/lib/admin/verify"
import { isSecureRequest } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return authJson({ error: "Open the admin console to continue." }, 403)
  }
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return authJson(failure.body, failure.status)
  if (gate.state !== "ok") {
    return authJson({ error: "Sign in again." }, 401)
  }

  const ip = clientIp(request.headers)
  const key = `admin-reauth:${ip}:${gate.user?.created}`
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
  const result = await verifyAdminMfaCode(
    String(gate.user?.created ?? ""),
    code
  )
  if (!result.ok) {
    const wait = noteFailure(key)
    if (wait) await delay(wait)
    await appendAudit({
      actorId: String(gate.user?.created ?? ""),
      actorUsername: gate.user?.username ?? "unknown",
      action: "auth.reauth.failed",
      detail: { reason: result.reason },
    }).catch(() => undefined)
    return authJson(
      {
        error:
          result.reason === "replayed"
            ? "That code was already used. Wait for the next one."
            : "That code didn’t match. Try the current one.",
      },
      401
    )
  }

  clearFailures(key)
  const oldToken = adminSessionToken(request)
  if (!oldToken) {
    return authJson({ error: "Your admin session ended. Sign in again." }, 401)
  }
  const { token } = await rotateAdminSession(
    oldToken,
    String(gate.user?.created ?? ""),
    gate.user?.username ?? "unknown",
    request.headers.get("user-agent") || ""
  )
  await appendAudit({
    actorId: String(gate.user?.created ?? ""),
    actorUsername: gate.user?.username ?? "unknown",
    action: "auth.reauth",
  }).catch(() => undefined)
  return setAdminSession(authJson({ ok: true }), token, isSecureRequest(request))
}
