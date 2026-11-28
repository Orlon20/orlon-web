import { verifyAccountMfaCode } from "@/lib/orlon/account-security"
import { verifyRecoveryForAdmin, verifyTotpForAdmin } from "./store"

/**
 * Check an authenticator or recovery code for the console. If this console
 * has no separate admin enrollment, the Orlon account's enrollment is
 * accepted instead. The code still has to be fresh, and the account record's
 * replay protection is shared with normal account sign-in.
 */
export async function verifyAdminMfaCode(
  id: string,
  code: string,
  recovery = false
) {
  const admin = recovery
    ? await verifyRecoveryForAdmin(id, code)
    : await verifyTotpForAdmin(id, code)
  if (admin.ok || admin.reason !== "not_enrolled") return admin
  return verifyAccountMfaCode(id, code)
}
