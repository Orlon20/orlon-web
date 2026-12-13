import { createOpenAICompatible } from "@ai-sdk/openai-compatible"

/**
 * MartLLM (https://martllm.com) — an OpenAI-compatible marketplace. One key
 * reaches Claude, GPT, Gemini, Grok, DeepSeek, GLM, Qwen, MiniMax and more;
 * each request is sent to an available third-party provider for the exact
 * model named and billed at its price as served (no MartLLM fee).
 *
 * Docs: https://martllm.com/docs
 *   - baseURL `https://api.martllm.com/v1`, `Authorization: Bearer <ull_ key>`
 *   - Chat Completions at /chat/completions — the compatible provider posts
 *     there, which is exactly what it implements.
 *
 * The key is server-only. Set MARTLLM_API_KEY in the environment — never
 * commit a real key. Callers may pass a BYOK key; it takes precedence over
 * the environment key.
 *
 * Precedence with no explicit key: the dashboard-saved platform key
 * (/admin/keys, see lib/admin/martllm-key-store.ts) beats the environment
 * variable, so replacing the key in the console takes effect everywhere.
 * That resolution is async and server-only — see lib/martllm-server.ts.
 * This module stays client-safe (the model catalog imports it), so
 * `martllmApiKey()` here is synchronous and environment-only.
 */

export const MARTLLM_BASE_URL = "https://api.martllm.com/v1"

export function martllmApiKey(explicit?: string): string | undefined {
  const key =
    explicit?.trim() ||
    process.env.MARTLLM_API_KEY?.trim() ||
    undefined
  return key || undefined
}

export function createMartLLM(apiKey?: string) {
  return createOpenAICompatible({
    name: "martllm",
    baseURL: MARTLLM_BASE_URL,
    apiKey: martllmApiKey(apiKey),
  })
}

/** True when a key exists (BYOK or environment), so selection can fail soft. */
export function isMartLLMConfigured(apiKey?: string): boolean {
  return Boolean(martllmApiKey(apiKey))
}

/**
 * Sends one chat completion through the same provider the catalog uses.
 * Environment/explicit key only — server routes that must honour the
 * dashboard-saved key resolve it first and pass it in (see
 * lib/martllm-server.ts).
 */
export async function pingMartLLM(
  modelId: string,
  apiKey?: string
): Promise<{ text: string; model: string }> {
  const key = martllmApiKey(apiKey)
  if (!key) {
    throw new Error(
      "No MartLLM key is set. Add one in Admin → API keys, set MARTLLM_API_KEY (see .env.example), or pass a key."
    )
  }
  const res = await fetch(`${MARTLLM_BASE_URL}/chat/completions`, {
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
      `MartLLM ${res.status}: ${body.error?.message ?? res.statusText}`
    )
  }
  const text = body.choices?.[0]?.message?.content?.trim() ?? ""
  if (!text) throw new Error("MartLLM returned an empty response")
  return { text, model: body.model ?? modelId }
}
