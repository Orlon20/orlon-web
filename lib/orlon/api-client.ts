/**
 * Calls Orlon's API Worker (`quark-proxy`).
 *
 * Uses the private Cloudflare `API` Service Binding when running inside a
 * Worker (zero public DNS/TLS round-trip) and falls back to `fetch` in local
 * Node development, tests, or when `ORLON_API_BASE_URL` points elsewhere.
 */
const DEFAULT_ORIGIN = "https://api.orlon.org"

export const ORLON_API_BASE_URL = (
  process.env.ORLON_API_BASE_URL || DEFAULT_ORIGIN
).replace(/\/$/, "")

type ServiceBinding = {
  fetch: (input: string | Request, init?: RequestInit) => Promise<Response>
}

async function apiBinding(): Promise<ServiceBinding | null> {
  if (
    process.env.ORLON_API_BASE_URL &&
    process.env.ORLON_API_BASE_URL.replace(/\/$/, "") !== DEFAULT_ORIGIN
  ) {
    return null
  }
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare")
    const env = getCloudflareContext()?.env as
      | Record<string, unknown>
      | undefined
    const service = env?.API as ServiceBinding | undefined
    return service && typeof service.fetch === "function" ? service : null
  } catch {
    return null
  }
}

/** Fetch a path on `quark-proxy`, preferring the private `API` Service Binding. */
export async function apiFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const normalized = path.startsWith("/") ? path : `/${path}`
  const target = `${ORLON_API_BASE_URL}${normalized}`
  const service = await apiBinding()
  if (!service) return fetch(target, init)

  // Cloudflare Service Bindings do not accept Next.js `cache` options on RequestInit
  // in all runtimes; strip `cache` cleanly while preserving signal, headers, method, body.
  const rest: RequestInit = { ...init }
  delete rest.cache
  try {
    const response = await service.fetch(target, rest)
    const contentType = response.headers.get("content-type") || ""
    // In Next dev (OpenNext Cloudflare shim), an unlinked Wrangler service binding
    // responds with a plain-text 503 stub instead of JSON from the worker.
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
