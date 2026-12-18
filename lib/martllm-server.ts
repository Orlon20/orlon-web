import { dashboardMartLLMKey } from "./admin/martllm-key-store.ts"
import { createMartLLM, martllmApiKey } from "./martllm.ts"

/**
 * Server-only MartLLM key resolution with the dashboard layer.
 *
 * Precedence: explicit BYOK key > dashboard-saved platform key (/admin/keys,
 * encrypted in lib/admin/martllm-key-store.ts) > MARTLLM_API_KEY env.
 *
 * This lives apart from lib/martllm.ts because the model catalog imports
 * that module from client components; pulling the fs/D1-backed store into it
 * breaks the browser bundle. Server routes import from here instead.
 */
export async function resolveMartLLMApiKey(
  explicit?: string
): Promise<string | undefined> {
  const direct = explicit?.trim()
  if (direct) return direct
  const dashboard = (await dashboardMartLLMKey().catch(() => null))?.trim()
  if (dashboard) return dashboard
  return martllmApiKey()
}

/** Builds the provider with the fully resolved platform key. */
export async function createMartLLMResolved(apiKey?: string) {
  return createMartLLM(await resolveMartLLMApiKey(apiKey))
}
