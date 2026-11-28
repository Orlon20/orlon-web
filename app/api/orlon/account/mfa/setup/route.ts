import {
  accountMfaStatus,
  accountOtpauthUrl,
  createAccountMfaEnrollment,
} from "@/lib/orlon/account-security"
import { json } from "@/lib/orlon/route-utils"
import { assertSameOrigin, getSession } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const origin = assertSameOrigin(request)
  if (origin) return json({ error: origin }, 403)

  const session = await getSession(request)
  if (session.state === "unsure") {
    return json({ error: "Orlon couldn’t check your account." }, 503)
  }
  if (session.state !== "signedIn") {
    return json({ error: "Sign in to set up two-factor authentication." }, 401)
  }
  const created = session.user.created
  if (!created) {
    return json(
      { error: "Two-factor authentication isn’t available for this account." },
      422
    )
  }

  try {
    const status = await accountMfaStatus(String(created))
    if (status.enrolled) {
      return json({ error: "Two-factor authentication is already on." }, 409)
    }
    const { secret } = await createAccountMfaEnrollment(
      String(created),
      session.user.username
    )
    if (!secret) {
      return json({ error: "Two-factor authentication is already on." }, 409)
    }
    return json({
      secret,
      uri: accountOtpauthUrl(secret, session.user.username),
      account: session.user.username,
    })
  } catch {
    return json(
      { error: "The authenticator setup couldn’t start. Try again." },
      503
    )
  }
}
