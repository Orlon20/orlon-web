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

export function withResult(path: string, result: string) {
  const target = new URL(path || "/", "http://x")
  target.searchParams.set("googleSignIn", result)
  return target.pathname + target.search
}
