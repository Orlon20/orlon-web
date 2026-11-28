import { createHash, randomBytes } from "crypto"
import { ORLON_API_BASE_URL } from "@/lib/orlon/catalog"
import {
  GOOGLE_CALLBACK,
  GOOGLE_WEB_ORIGIN,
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
const loopback = (origin: string) =>
  /^http:\/\/(?:localhost|127\.0\.0\.1):\d{2,5}$/.test(origin)

/** Whether "Continue with Google" can work here, and why not if it can't. */
export async function GET(request: Request) {
  let enabled = false
  try {
    const reply = await fetch(`${ORLON_API_BASE_URL}/v1/auth/providers`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    })
    enabled = reply.ok && (await reply.json())?.webGoogle === true
  } catch {
    enabled = false
  }
  const origin = browserOrigin(request)
  const here = origin === GOOGLE_WEB_ORIGIN || loopback(origin)
  const stagingReady = process.env.ORLON_GOOGLE_STAGING_READY !== "0"
  return json({
    available: enabled && here && stagingReady,
    reason: !enabled
      ? "Google sign-in isn't switched on for Orlon yet."
      : !stagingReady
        ? "Google sign-in for staging is waiting for the API callback allowlist."
        : here
          ? null
          : `Google sign-in works on ${new URL(GOOGLE_WEB_ORIGIN).host}.`,
  })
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
  const local = loopback(origin)
  if (!web && !local)
    return fail(
      409,
      `Google sign-in works on ${new URL(GOOGLE_WEB_ORIGIN).host} or localhost.`
    )

  const body = await readBody(request, 1000)
  const returnTo = safeReturn(body?.returnTo)
  const verifier = randomBytes(32).toString("hex")
  const challenge = createHash("sha256").update(verifier).digest("base64url")
  const query = new URLSearchParams({
    provider: "google",
    challenge,
    return_to: (web ? GOOGLE_WEB_ORIGIN : origin) + GOOGLE_CALLBACK,
  })
  let location: string | null = null
  try {
    const upstream = await fetch(
      `${ORLON_API_BASE_URL}/v1/auth/start?${query}`,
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
  if (!location || new URL(location).origin !== "https://accounts.google.com")
    return fail(502, "Google sign-in couldn't start. Try again.")

  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  })
  headers.append("Set-Cookie", shortCookie(VERIFIER_COOKIE, verifier))
  headers.append("Set-Cookie", shortCookie(RETURN_COOKIE, returnTo))
  return new Response(JSON.stringify({ url: location }), { headers })
}
