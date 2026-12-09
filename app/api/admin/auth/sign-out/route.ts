import { authJson, clearAdminSession } from "@/lib/admin/auth-response"
import { adminSessionToken, getAdminGate } from "@/lib/admin/identity"
import { sameOrigin } from "@/lib/admin/request"
import { deleteAdminSession } from "@/lib/admin/session-store"
import { appendAudit } from "@/lib/admin/store"
import { isSecureRequest } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return authJson({ error: "Open the admin console to continue." }, 403)
  }
  const token = adminSessionToken(request)
  try {
    await deleteAdminSession(token)
  } catch (error) {
    // Still clear the cookie below: a store error must not leave the console
    // looking signed in.
    console.error("Failed to delete admin session:", error)
  }
  const gate = await getAdminGate(request).catch(() => null)
  if (gate?.state === "ok" && gate.user) {
    await appendAudit({
      actorId: String(gate.user.created),
      actorUsername: gate.user.username,
      action: "auth.signout",
    }).catch(() => undefined)
  }
  return clearAdminSession(authJson({ ok: true }), isSecureRequest(request))
}
