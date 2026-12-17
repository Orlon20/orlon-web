import { verifyAccountMfaCode } from "@/lib/orlon/account-security"
import { verifyRecoveryForAdmin, verifyTotpForAdmin } from "./store"

/**
 * Check an authenticator or recovery code for the console. An administrator
 * can have two valid second factors: the console's own enrollment and the
 * Orlon account's enrollment. Accept either. The admin record is tried first
 * so existing consoles keep working; if that code is not valid there, the
 * account authenticator gets a chance instead of locking the person out.
 */
export async function verifyAdminMfaCode(
  id: string,
  code: string,
  recovery = false
) {
  const admin = recovery
    ? await verifyRecoveryForAdmin(id, code)
    : await verifyTotpForAdmin(id, code)
  if (admin.ok) return admin

  const account = await verifyAccountMfaCode(id, code, {
    allowRecovery: recovery,
  })
  if (account.ok) return account

  if (admin.reason === "replayed" || account.reason === "replayed")
    return { ok: false as const, reason: "replayed" as const }
  if (admin.reason === "not_enrolled" && account.reason === "not_enrolled")
    return { ok: false as const, reason: "not_enrolled" as const }
  return { ok: false as const, reason: "invalid" as const }
}
