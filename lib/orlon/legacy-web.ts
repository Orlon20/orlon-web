/**
 * Calls the original `orlon-web` Worker.
 *
 * `legacy.orlon.org` is its public name, but a public round trip is fragile:
 * the hostname can be missing from DNS, and a Worker fetching its own public
 * origin can loop. The deployment binds that Worker as `WEB`, so the same
 * request can go over Cloudflare's private service network. Local Node builds
 * have no binding and use the public URL.
 */
const ORIGIN = (
  process.env.ORLON_WEB_ORIGIN ||
  process.env.ORLON_DISCOVER_ORIGIN ||
  "https://legacy.orlon.org"
).replace(/\/$/, "")

type ServiceBinding = {
  fetch: (input: string, init?: RequestInit) => Promise<Response>
}

async function binding(): Promise<ServiceBinding | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare")
    const env = getCloudflareContext()?.env as
      | Record<string, unknown>
      | undefined
    const service = env?.WEB as ServiceBinding | undefined
    return service && typeof service.fetch === "function" ? service : null
  } catch {
    return null
  }
}

/** Fetch a path on the original site, through the binding when present. */
export async function webFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const target = `${ORIGIN}${path}`
  const service = await binding()
  return service ? service.fetch(target, init) : fetch(target, init)
}

export { ORIGIN as LEGACY_WEB_ORIGIN }
