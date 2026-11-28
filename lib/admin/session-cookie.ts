import { serialize } from "cookie"
import { ADMIN_SESSION_COOKIE, adminCookieOptions } from "./server"

/** A serialized admin session cookie for routes that build plain Responses. */
export function adminSessionCookie(token: string) {
  return serialize(ADMIN_SESSION_COOKIE, token, adminCookieOptions)
}
