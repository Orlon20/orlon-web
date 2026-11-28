import { serialize } from "cookie"
import { adminCookieOptions, adminSessionCookieName } from "./server"

/** A serialized admin session cookie for routes that build plain Responses. */
export function adminSessionCookie(
  token: string,
  secure = process.env.NODE_ENV === "production"
) {
  return serialize(
    adminSessionCookieName(secure),
    token,
    adminCookieOptions(secure)
  )
}
