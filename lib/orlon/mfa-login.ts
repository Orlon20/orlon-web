import {
  accountMfaStatus,
  isTrustedDevice,
  pendingMfaCookie,
} from "./account-security"
import { isSecureRequest } from "./session"
import type { OrlonUser } from "./session"

/**
 * The one place sign-in decides whether an Orlon session may be handed to the
 * browser or has to wait for an authenticator code. Returns the pending
 * cookie, or null when the session can be accepted immediately.
 */
export async function accountMfaChallenge(
  request: Request,
  token: string,
  user: OrlonUser,
  pending: boolean
) {
  if (!user.created) return null
  const id = String(user.created)
  const status = await accountMfaStatus(id)
  if (!status.enrolled || !status.enrolledAt) return null
  if (await isTrustedDevice(request, id, status.enrolledAt)) return null
  return pendingMfaCookie(
    {
      id,
      username: user.username,
      token,
      user,
      pending,
    },
    isSecureRequest(request)
  )
}
