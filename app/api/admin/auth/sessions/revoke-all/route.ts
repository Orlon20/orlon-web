import {
  authJson,
  clearAdminSession,
  gateFailure,
} from "@/lib/admin/auth-response"
import { getAdminGate } from "@/lib/admin/identity"
import { sameOrigin } from "@/lib/admin/request"
import {
  deleteAllAdminSessions,
  isRecentAdminAuth,
} from "@/lib/admin/session-store"
import { appendAudit } from "@/lib/admin/store"
import { isSecureRequest } from "@/lib/orlon/session"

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
  if (!gate.isOwner) {
    return authJson(
      { error: "Only the owner can sign out every administrator." },
      403
    )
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
  await deleteAllAdminSessions()
  await appendAudit({
    actorId: String(gate.user.created),
    actorUsername: gate.user.username,
    action: "auth.sessions.revoked_all",
  }).catch(() => undefined)
  return clearAdminSession(authJson({ ok: true }), isSecureRequest(request))
}
