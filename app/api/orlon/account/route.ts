import { json } from "@/lib/orlon/route-utils"
import {
  clearSessionCookie,
  getSession,
  isSecureRequest,
} from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

/** Who is signed in to Orlon on this browser. */
export async function GET(request: Request) {
  const fresh = new URL(request.url).searchParams.get("fresh") === "1"
  const session = await getSession(request, { fresh })

  if (session.state === "signedIn" || session.state === "pending") {
    return json({ state: session.state, user: session.user })
  }
  // Only a definite "signed out" from Orlon removes a stale cookie.
  const hadCookie = (request.headers.get("cookie") || "").includes(
    "orlon_session="
  )
  return json(
    { state: session.state },
    200,
    session.state === "signedOut" && hadCookie
      ? [clearSessionCookie(isSecureRequest(request))]
      : []
  )
}
