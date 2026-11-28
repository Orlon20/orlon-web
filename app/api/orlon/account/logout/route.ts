import { clearPendingMfaCookie } from "@/lib/orlon/account-security"
import { fail, json } from "@/lib/orlon/route-utils"
import {
  assertSameOrigin,
  clearSessionCookie,
  forgetSession,
  isSecureRequest,
  sessionToken,
} from "@/lib/orlon/session"

export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return fail(403, origin)
  forgetSession(sessionToken(request))
  return json({ state: "signedOut" }, 200, [
    clearSessionCookie(isSecureRequest(request)),
    clearPendingMfaCookie(isSecureRequest(request)),
  ])
}
