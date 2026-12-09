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
  process.env.ORLON_WEB_ORIGIN || "https://legacy.orlon.org"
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
  if (!service) return fetch(target, init)

  const rest: RequestInit = { ...init }
  delete rest.cache
  try {
    const response = await service.fetch(target, rest)
    const contentType = response.headers.get("content-type") || ""
    if (
      process.env.NODE_ENV === "development" &&
      response.status === 503 &&
      !contentType.includes("application/json")
    ) {
      return fetch(target, init)
    }
    return response
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      return fetch(target, init)
    }
    throw error
  }
}

export { ORIGIN as LEGACY_WEB_ORIGIN }
