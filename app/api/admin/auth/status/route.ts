import { authJson, gateFailure } from "@/lib/admin/auth-response"
import { getAdminGate } from "@/lib/admin/identity"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const gate = await getAdminGate(request)
  const failure = gateFailure(gate)
  if (failure) return authJson(failure.body, failure.status)
  if (gate.state !== "ok" || !gate.user) {
    return authJson({ error: "Sign in again." }, 401)
  }
  return authJson({
    ok: true,
    user: gate.user,
    isOwner: gate.isOwner,
    permissions: gate.permissions,
    mfaSource: gate.mfaSource,
    mfaEnrolledAt: gate.mfaEnrolledAt,
    recoveryRemaining: gate.recoveryRemaining,
    sessionExpiresAt: gate.sessionExpiresAt,
    mfaAt: gate.mfaAt,
  })
}
