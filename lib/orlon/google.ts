import { apiFetch, ORLON_API_BASE_URL } from "./api-client"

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
    // `pathname` can still be protocol-relative after normalization
    // ("/./\\evil.com" becomes "//evil.com"), which would be an open redirect.
    const path = parsed.pathname + parsed.search
    return parsed.host === "x" && !path.startsWith("//") ? path : "/"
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

let cachedProviders: { key: string; at: number; enabled: boolean } | null = null

/** Computes whether "Continue with Google" is active for the given request origin. */
export async function getGoogleSignInAvailability(
  origin: string,
  apiBaseUrl: string
): Promise<GoogleAvailability> {
  const normalizedBase = apiBaseUrl.replace(/\/+$/, "")
  const now = Date.now()
  let enabled = false
  if (
    cachedProviders &&
    cachedProviders.key === normalizedBase &&
    now - cachedProviders.at < 60_000
  ) {
    enabled = cachedProviders.enabled
  } else {
    try {
      const init = {
        cache: "no-store" as const,
        signal: AbortSignal.timeout(4000),
      }
      const reply =
        normalizedBase === ORLON_API_BASE_URL
          ? await apiFetch("/v1/auth/providers", init)
          : await fetch(`${normalizedBase}/v1/auth/providers`, init)
      enabled = reply.ok && (await reply.json())?.webGoogle === true
      if (reply.ok) cachedProviders = { key: normalizedBase, at: now, enabled }
    } catch {
      enabled = false
    }
  }
  const here = origin === GOOGLE_WEB_ORIGIN || isLoopbackOrigin(origin)
  return {
    available: enabled && here,
    reason: !enabled
      ? "Google sign-in isn't switched on for Orlon yet."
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
