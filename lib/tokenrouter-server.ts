import { dashboardTokenRouterKey } from "./admin/tokenrouter-key-store.ts"
import { createTokenRouter, tokenrouterApiKey } from "./tokenrouter.ts"

/**
 * Server-only TokenRouter key resolution with the dashboard layer.
 *
 * Precedence: explicit BYOK key > dashboard-saved platform key (/admin/keys,
 * encrypted in lib/admin/tokenrouter-key-store.ts) > TOKENROUTER_API_KEY env.
 *
 * This lives apart from lib/tokenrouter.ts because the model catalog imports
 * that module from client components; pulling the fs/D1-backed store into it
 * breaks the browser bundle. Server routes import from here instead.
 */
export async function resolveTokenRouterApiKey(
  explicit?: string
): Promise<string | undefined> {
  const direct = explicit?.trim()
  if (direct) return direct
  const dashboard = (await dashboardTokenRouterKey().catch(() => null))?.trim()
  if (dashboard) return dashboard
  return tokenrouterApiKey()
}

/** Builds the provider with the fully resolved platform key. */
export async function createTokenRouterResolved(apiKey?: string) {
  return createTokenRouter(await resolveTokenRouterApiKey(apiKey))
}
