import { createHash, randomBytes } from "crypto"
import { apiFetch, ORLON_API_BASE_URL } from "@/lib/orlon/api-client"
import {
  getGoogleSignInAvailability,
  GOOGLE_CALLBACK,
  GOOGLE_WEB_ORIGIN,
  isLoopbackOrigin,
  RETURN_COOKIE,
  safeReturn,
  shortCookie,
  VERIFIER_COOKIE,
} from "@/lib/orlon/google"
import { fail, json, readBody } from "@/lib/orlon/route-utils"
import { assertSameOrigin, throttled } from "@/lib/orlon/session"

export const dynamic = "force-dynamic"

/** The origin the browser actually used, not Next's internal request URL. */
function browserOrigin(request: Request) {
  const url = new URL(request.url)
  const host =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    url.host
  const proto =
    request.headers.get("x-forwarded-proto") || url.protocol.replace(":", "")
  return `${proto}://${host}`
}
/** Whether "Continue with Google" can work here, and why not if it can't. */
export async function GET(request: Request) {
  const origin = browserOrigin(request)
  return json(await getGoogleSignInAvailability(origin, ORLON_API_BASE_URL))
}

/** Starts the Google flow; returns the Google URL to open. */
export async function POST(request: Request) {
  const blocked = assertSameOrigin(request)
  if (blocked) return fail(403, blocked)
  if (throttled(request)) return fail(429, "Too many tries. Wait a minute.")
  const origin = browserOrigin(request)
  const web = origin === GOOGLE_WEB_ORIGIN
  // The API accepts a loopback return for local development; Google still
  // redirects to the API's registered callback, never straight to a laptop.
  const local = isLoopbackOrigin(origin)
  if (!web && !local)
    return fail(
      409,
      `Google sign-in works on ${new URL(GOOGLE_WEB_ORIGIN).host} or localhost.`
    )

  const body = await readBody(request, 1000)
  const android = body?.android === true
  const returnTo = safeReturn(body?.returnTo)
  const verifier = randomBytes(32).toString("hex")
  const challenge = createHash("sha256").update(verifier).digest("base64url")
  const query = new URLSearchParams({
    provider: "google",
    challenge,
    return_to: android
      ? "org.orlon.chat://auth"
      : (web ? GOOGLE_WEB_ORIGIN : origin) + GOOGLE_CALLBACK,
  })
  let location: string | null = null
  try {
    const upstream = await apiFetch(
      `/v1/auth/start?${query}`,
      {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    )
    location = upstream.status === 302 ? upstream.headers.get("location") : null
  } catch {
    location = null
  }
  let allowed = false
  if (location) {
    try {
      allowed = new URL(location).origin === "https://accounts.google.com"
    } catch {
      // A malformed Location is simply not allowed.
    }
  }
  if (!allowed)
    return fail(502, "Google sign-in couldn't start. Try again.")

  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  })
  if (!android) {
    headers.append("Set-Cookie", shortCookie(VERIFIER_COOKIE, verifier))
    headers.append("Set-Cookie", shortCookie(RETURN_COOKIE, returnTo))
  }
  return new Response(
    JSON.stringify(android ? { url: location, verifier } : { url: location }),
    { headers }
  )
}
