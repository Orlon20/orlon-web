import { createOpenAICompatible } from "@ai-sdk/openai-compatible"

/**
 * GPU Router (https://gpurouter.io) — an OpenAI-compatible gateway. One key
 * reaches Claude, GPT, Gemini, Grok, DeepSeek and more; each request is
 * routed to the least expensive eligible route for the exact model named.
 *
 * Docs: https://gpurouter.io/blog/ai-sdk-openai-compatible
 *   - baseURL `https://gpurouter.io/v1`, `Authorization: Bearer <key>`
 *   - Chat Completions only (no Responses API) — the compatible provider
 *     posts to /chat/completions, which is exactly what it implements.
 *
 * The key is server-only. Set GPU_ROUTER_API_KEY (or GPUROUTER_API_KEY) in
 * the environment — never commit a real key. Callers may pass a BYOK key;
 * it takes precedence over the environment key.
 *
 * Precedence with no explicit key: the dashboard-saved platform key
 * (/admin/keys, see lib/admin/gpu-router-key-store.ts) beats the environment
 * variable, so replacing the key in the console takes effect everywhere.
 * That resolution is async and server-only — see lib/gpurouter-server.ts.
 * This module stays client-safe (the model catalog imports it), so
 * `gpuRouterApiKey()` here is synchronous and environment-only.
 */

export const GPU_ROUTER_BASE_URL = "https://gpurouter.io/v1"

export function gpuRouterApiKey(explicit?: string): string | undefined {
  const key =
    explicit?.trim() ||
    process.env.GPU_ROUTER_API_KEY?.trim() ||
    process.env.GPUROUTER_API_KEY?.trim() ||
    undefined
  return key || undefined
}

export function createGpuRouter(apiKey?: string) {
  return createOpenAICompatible({
    name: "gpurouter",
    baseURL: GPU_ROUTER_BASE_URL,
    apiKey: gpuRouterApiKey(apiKey),
  })
}

/** True when a key exists (BYOK or environment), so selection can fail soft. */
export function isGpuRouterConfigured(apiKey?: string): boolean {
  return Boolean(gpuRouterApiKey(apiKey))
}

/**
 * Sends one chat completion through the same provider the catalog uses.
 * Environment/explicit key only — server routes that must honour the
 * dashboard-saved key resolve it first and pass it in (see
 * lib/gpurouter-server.ts).
 */
export async function pingGpuRouter(
  modelId: string,
  apiKey?: string
): Promise<{ text: string; model: string }> {
  const key = gpuRouterApiKey(apiKey)
  if (!key) {
    throw new Error(
      "No GPU Router key is set. Add one in Admin → API keys, set GPU_ROUTER_API_KEY (see .env.example), or pass a key."
    )
  }
  const res = await fetch(`${GPU_ROUTER_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: modelId,
      messages: [{ role: "user", content: "Reply with exactly: ok" }],
      max_tokens: 512,
    }),
  })
  const body = (await res.json().catch(() => ({}))) as {
    choices?: { message?: { content?: string } }[]
    model?: string
    error?: { message?: string }
  }
  if (!res.ok) {
    throw new Error(
      `GPU Router ${res.status}: ${body.error?.message ?? res.statusText}`
    )
  }
  const text = body.choices?.[0]?.message?.content?.trim() ?? ""
  if (!text) throw new Error("GPU Router returned an empty response")
  return { text, model: body.model ?? modelId }
}
