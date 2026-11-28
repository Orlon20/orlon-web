import {
  clearPendingMfaCookie,
  readPendingMfa,
} from "@/lib/orlon/account-security"
import { json } from "@/lib/orlon/route-utils"
import { assertSameOrigin, isSecureRequest } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

/** Whether this browser is holding a sign-in that still needs a code. */
export async function GET(request: Request) {
  const pending = await readPendingMfa(request)
  if (!pending) {
    return json({ pending: false }, 200, [
      clearPendingMfaCookie(isSecureRequest(request)),
    ])
  }
  return json({
    pending: true,
    username: pending.username,
    expiresAt: pending.exp,
  })
}

/** Abandon the paused sign-in and forget the waiting token. */
export async function DELETE(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return json({ error: origin }, 403)
  return json({ pending: false }, 200, [
    clearPendingMfaCookie(isSecureRequest(request)),
  ])
}
