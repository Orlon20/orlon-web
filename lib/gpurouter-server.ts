import { dashboardGpuRouterKey } from "./admin/gpu-router-key-store.ts"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import { GPU_ROUTER_BASE_URL, gpuRouterApiKey } from "./gpurouter.ts"

/**
 * Server-only GPU Router key resolution with the dashboard layer.
 *
 * Precedence: explicit BYOK key > dashboard-saved platform key (/admin/keys,
 * encrypted in lib/admin/gpu-router-key-store.ts) > GPU_ROUTER_API_KEY env.
 *
 * This lives apart from lib/gpurouter.ts because the model catalog imports
 * that module from client components; pulling the fs/D1-backed store into it
 * breaks the browser bundle. Server routes import from here instead.
 */
export async function resolveGpuRouterApiKey(
  explicit?: string
): Promise<string | undefined> {
  const direct = explicit?.trim()
  if (direct) return direct
  const dashboard = (await dashboardGpuRouterKey().catch(() => null))?.trim()
  if (dashboard) return dashboard
  return gpuRouterApiKey()
}

/** Builds the provider with the fully resolved platform key. */
export async function createGpuRouterResolved(apiKey?: string) {
  return createOpenAICompatible({
    name: "gpurouter",
    baseURL: GPU_ROUTER_BASE_URL,
    apiKey: await resolveGpuRouterApiKey(apiKey),
  })
}
