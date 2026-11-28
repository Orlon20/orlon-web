/**
 * Which legal terms this build presents, and the small cookie that records
 * acceptance. Bump CURRENT_TERMS_VERSION when the published terms change; an
 * older cookie then stops counting and the legal notice returns until the
 * person accepts the new version by messaging or signing in.
 */
export const CURRENT_TERMS_VERSION = "2026-11-18.1"

export const TERMS_COOKIE = "orlon_terms"
export const TERMS_URL = "https://orlon.org/terms"
export const PRIVACY_URL = "https://orlon.org/privacy"

const MAX_AGE = 31536000

/** Read the raw cookie value, tolerating an encoded or plain version. */
export function readTermsCookie(
  cookie: string | null | undefined
): string | null {
  if (!cookie) return null
  const value = cookie.trim()
  if (!value) return null
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function hasCurrentTerms(cookie: string | null | undefined): boolean {
  return readTermsCookie(cookie) === CURRENT_TERMS_VERSION
}

/** Server-side Set-Cookie value. Signed-in routes write this after a session. */
export function termsCookie(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : ""
  return `${TERMS_COOKIE}=${encodeURIComponent(CURRENT_TERMS_VERSION)}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`
}

/**
 * Client-side acceptance. The cookie is the durable record; the boolean says
 * whether the browser actually stored it, so a blocked cookie never makes the
 * composer claim acceptance that wasn't recorded.
 */
export function writeTermsAcceptance(): boolean {
  if (typeof document === "undefined") return false
  const secure = location.protocol === "https:" ? "; Secure" : ""
  document.cookie = `${TERMS_COOKIE}=${encodeURIComponent(CURRENT_TERMS_VERSION)}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`
  for (const part of document.cookie.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === TERMS_COOKIE) {
      return readTermsCookie(rest.join("=")) === CURRENT_TERMS_VERSION
    }
  }
  return false
}
