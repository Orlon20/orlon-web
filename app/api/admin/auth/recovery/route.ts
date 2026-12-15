import { authJson, gateFailure } from "@/lib/admin/auth-response"
import { getAdminGate } from "@/lib/admin/identity"
import { sameOrigin } from "@/lib/admin/request"
import { isRecentAdminAuth } from "@/lib/admin/session-store"
import { appendAudit, replaceRecoveryCodes } from "@/lib/admin/store"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return authJson({ error: "Open the admin console to continue." }, 403)
  }
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return authJson(failure.body, failure.status)
  if (gate.state !== "ok" || !gate.user) {
    return authJson({ error: "Sign in again." }, 401)
  }
  if (!isRecentAdminAuth(gate.session)) {
    return authJson(
      {
        error: "Confirm your authenticator code to continue.",
        code: "reauth_required",
      },
      403
    )
  }
  if (gate.mfaSource === "account") {
    return authJson(
      {
        error:
          "Recovery codes are managed in your Orlon account two-factor settings.",
      },
      409
    )
  }
  const codes = await replaceRecoveryCodes(String(gate.user.created))
  if (!codes) {
    return authJson(
      { error: "Console two-factor authentication is not enrolled." },
      409
    )
  }
  await appendAudit({
    actorId: String(gate.user.created),
    actorUsername: gate.user.username,
    action: "mfa.recovery.rotated",
    detail: { count: codes.length },
  }).catch(() => undefined)
  return authJson({ ok: true, recoveryCodes: codes })
}
