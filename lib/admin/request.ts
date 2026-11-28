/** Cookie and same-origin helpers shared by the admin auth routes. */

export function readCookie(request: Request, name: string) {
  const header = request.headers.get("cookie")
  if (!header) return undefined
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="))
      } catch {
        return rest.join("=")
      }
    }
  }
  return undefined
}

/**
 * Admin writes must come from this exact origin. Browsers send Origin on
 * fetch; rejecting a missing header stops a non-browser form post too.
 */
export function sameOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site")
  if (site && site !== "same-origin" && site !== "none") return false
  const origin = request.headers.get("origin")
  if (!origin) return false
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host") || ""
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}
