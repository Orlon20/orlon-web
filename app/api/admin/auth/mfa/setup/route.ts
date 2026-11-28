import { authJson, gateFailure } from "@/lib/admin/auth-response"
import { getAdminGate } from "@/lib/admin/identity"
import { otpauthUrl } from "@/lib/admin/mfa"
import { sameOrigin } from "@/lib/admin/request"
import { appendAudit } from "@/lib/admin/store"
import {
  accountMfaStatus,
  createAccountMfaEnrollment,
} from "@/lib/orlon/account-security"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return authJson({ error: "Open the admin console to continue." }, 403)
  }
  const gate = await getAdminGate(request)
  if (gate.state === "ok" || gate.state === "mfa_required") {
    return authJson({ error: "The authenticator is already set up." }, 409)
  }
  if (gate.state !== "mfa_setup") {
    const failure = gateFailure(gate)
    if (failure) return authJson(failure.body, failure.status)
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

  // Enroll the Orlon account's authenticator, not a second console-only
  // factor. The account record is what account sign-in and the admin gate
  // both read, so one authenticator entry works everywhere.
  const { secret } = await createAccountMfaEnrollment(
    String(gate.user.created),
    gate.user.username
  )
  const uri = otpauthUrl(secret, gate.user.username)
  try {
    await appendAudit({
      actorId: String(gate.user.created),
      actorUsername: gate.user.username,
      action: "mfa.setup.started",
    })
  } catch {
    return authJson(
      { error: "The security log is unavailable. Try again shortly." },
      503
    )
  }
  return authJson({ secret, uri, account: gate.user.username })
}
