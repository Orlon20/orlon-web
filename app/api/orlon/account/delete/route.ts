import { clearPendingMfaCookie } from "@/lib/orlon/account-security"
import {
  errorText,
  fail,
  json,
  orlonFetch,
  readBody,
} from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  clearSessionCookie,
  forgetSession,
  getSession,
  isSecureRequest,
  sessionToken,
  throttled,
} from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

/**
 * Delete the signed-in account for good. Orlon's account API removes the
 * account, its public images and its synced data; a password account must
 * confirm with its password, an account made with Google confirms with the
 * session alone (Orlon decides which). On success this device is signed out.
 */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return fail(403, origin)
  if (throttled(request))
    return fail(429, "Too many tries. Wait a few minutes.")
  const session = await getSession(request)
  if (session.state !== "signedIn") return fail(401, "Sign in first.")

  const body = await readBody(request, 2000)
  if (!body) return fail(400, "Confirm account deletion again.")
  if (body.username !== undefined && body.username !== session.user.username) {
    return fail(409, "The active account changed. Reopen Settings before deleting an account.")
  }
  const password = typeof body?.password === "string" ? body.password : ""
  if (password.length > 200) return fail(400, "That password isn't valid.")

  const { reply, data } = await orlonFetch(request, "/v1/auth/delete", {
    method: "POST",
    token: session.token,
    body: password ? { password } : {},
  })
  if (!reply) return fail(503, "Orlon can't connect right now. Try again.")
  if (!reply.ok) {
    const status = [400, 401, 403, 429].includes(reply.status)
      ? reply.status
      : 502
    return fail(
      status,
      errorText(data, "Your account couldn't be deleted. Try again.")
    )
  }

  forgetSession(sessionToken(request))
  return json({ deleted: true }, 200, [
    clearSessionCookie(isSecureRequest(request)),
    clearPendingMfaCookie(isSecureRequest(request)),
  ])
}
