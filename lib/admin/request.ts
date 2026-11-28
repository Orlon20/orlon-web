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
  // Browsers set this and pages cannot forge it. When a proxy rewrites the
  // Host header (the admin subdomain is rewritten to /admin), the origin and
  // host can legitimately differ; the browser's own same-origin signal is the
  // reliable check.
  const site = request.headers.get("sec-fetch-site")
  if (site === "same-origin") return true
  if (site && site !== "none") return false
  const origin = request.headers.get("origin")
  if (!origin) return false
  const hosts = [
    request.headers.get("x-forwarded-host"),
    request.headers.get("host"),
  ]
    .flatMap((value) => (value || "").split(","))
    .map((value) => value.trim())
    .filter(Boolean)
  try {
    const source = new URL(origin)
    if (hosts.includes(source.host)) return true
    // A proxy may rewrite admin.orlon.org to orlon.org while keeping the
    // browser's Origin. Both are the same Orlon site; accept that pair.
    const orlon = (hostname: string) =>
      hostname === "orlon.org" || hostname.endsWith(".orlon.org")
    if (!orlon(source.hostname)) return false
    return hosts.some((host) => orlon(host.split(":")[0]))
  } catch {
    return false
  }
}
