/**
 * Sign in with Google, through Orlon's API (PKCE). Orlon only returns from
 * Google to its public site's callback, so this works when the app is served
 * at that origin and Google is switched on in Orlon's API; otherwise the
 * status says it isn't available and no button pretends to work.
 */
export const GOOGLE_WEB_ORIGIN = (
  process.env.ORLON_GOOGLE_WEB_ORIGIN || "https://orlon.org"
).replace(/\/+$/, "")
export const GOOGLE_CALLBACK = "/api/account/google/callback"
export const VERIFIER_COOKIE = "orlon_google_verifier"
export const RETURN_COOKIE = "orlon_google_return"
export const ANDROID_GOOGLE_VERIFIER_KEY = "orlon_android_pkce"

const secure = () => process.env.NODE_ENV === "production"

export const shortCookie = (name: string, value: string) =>
  `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=600; HttpOnly; SameSite=Lax${secure() ? "; Secure" : ""}`
export const clearCookie = (name: string) =>
  `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure() ? "; Secure" : ""}`

/** Only a path on this site is a valid return: never an open redirect. */
export function safeReturn(value: unknown) {
  const text = typeof value === "string" ? value : ""
  if (!text.startsWith("/") || text.startsWith("//") || text.length > 500)
    return "/"
  try {
    const parsed = new URL(text, "http://x")
    return parsed.host === "x" ? parsed.pathname + parsed.search : "/"
  } catch {
    return "/"
  }
}

export type GoogleAvailability = {
  available: boolean
  reason: string | null
}

export const isLoopbackOrigin = (origin: string) =>
  /^http:\/\/(?:localhost|127\.0\.0\.1):\d{2,5}$/.test(origin)

/** Computes whether "Continue with Google" is active for the given request origin. */
export async function getGoogleSignInAvailability(
  origin: string,
  apiBaseUrl: string
): Promise<GoogleAvailability> {
  let enabled = false
  try {
    const reply = await fetch(`${apiBaseUrl}/v1/auth/providers`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    })
    enabled = reply.ok && (await reply.json())?.webGoogle === true
  } catch {
    enabled = false
  }
  const here = origin === GOOGLE_WEB_ORIGIN || isLoopbackOrigin(origin)
  const stagingReady = process.env.ORLON_GOOGLE_STAGING_READY !== "0"
  return {
    available: enabled && here && stagingReady,
    reason: !enabled
      ? "Google sign-in isn't switched on for Orlon yet."
      : !stagingReady
        ? "Google sign-in for staging is waiting for the API callback allowlist."
        : here
          ? null
          : `Google sign-in works on ${new URL(GOOGLE_WEB_ORIGIN).host}.`,
  }
}

export function withResult(path: string, result: string) {
  const target = new URL(path || "/", "http://x")
  target.searchParams.set("googleSignIn", result)
  return target.pathname + target.search
}
