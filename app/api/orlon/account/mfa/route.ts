import { accountMfaStatus } from "@/lib/orlon/account-security"
import { json } from "@/lib/orlon/route-utils"
import { getSession } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

/** Authenticator status for Settings → Account. */
export async function GET(request: Request) {
  const session = await getSession(request)
  if (session.state === "unsure") {
    return json({ error: "Orlon couldn’t check your account." }, 503)
  }
  if (session.state !== "signedIn") {
    return json({ error: "Sign in to manage two-factor authentication." }, 401)
  }
  const created = session.user.created
  if (!created) {
    return json({
      available: false,
      enrolled: false,
      enrolledAt: null,
      recoveryRemaining: 0,
    })
  }
  try {
    const status = await accountMfaStatus(String(created))
    return json({
      available: true,
      enrolled: status.enrolled,
      enrolledAt: status.enrolledAt,
      recoveryRemaining: status.recoveryRemaining,
    })
  } catch {
    return json(
      { error: "The two-factor settings couldn’t be read. Try again." },
      503
    )
  }
}
