import { readMartLLMModelState } from "@/lib/admin/martllm-model-store"
import { resolveMartLLMApiKey } from "@/lib/martllm-server"
import { MARTLLM_BASE_URL } from "@/lib/martllm"
import { DEEPSEEK_1214_CHAT, DEEPSEEK_1214_UPSTREAM } from "@/lib/orlon/deepseek-1214"
import { normalizeGatewayStream } from "@/lib/orlon/gateway-stream"

async function approvedModel() {
  const state = await readMartLLMModelState()
  if (state.removed.includes(DEEPSEEK_1214_CHAT)) return undefined
  return state.approved.find((row) =>
    row.id === DEEPSEEK_1214_CHAT && row.catalogId === DEEPSEEK_1214_UPSTREAM && row.tier !== "off" &&
    typeof row.inputUsd === "number" && row.inputUsd > 0 && row.inputUsd <= 2.5 &&
    typeof row.outputUsd === "number" && row.outputUsd > 0 && row.outputUsd <= 10
  )
}

export async function deepSeekChatCatalog() {
  const row = await approvedModel()
  if (!row) return new Response(null, { status: 404 })
  return Response.json({
    id: row.id, name: row.name, description: row.description, tier: row.tier,
    inputUsd: row.inputUsd, outputUsd: row.outputUsd, usageWeight: row.usageWeight,
    unlimited: row.unlimited, vision: row.vision, reasoning: row.reasoning, context: row.context,
  })
}

/** The proxy has already authenticated the caller and reserved usage. */
export async function deepSeekChatCompletion(request: Request) {
  const body = await request.json().catch(() => null)
  if (body?.model !== DEEPSEEK_1214_UPSTREAM || !Array.isArray(body.messages) || !body.messages.length ||
      !Number.isSafeInteger(body.max_tokens) || body.max_tokens < 1) {
    return new Response(null, { status: 400 })
  }
  if (!await approvedModel()) return new Response(null, { status: 404 })
  const key = await resolveMartLLMApiKey()
  if (!key) return new Response(null, { status: 503 })
  const reply = await fetch(`${MARTLLM_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    redirect: "manual",
    signal: request.signal,
    body: JSON.stringify({
      model: DEEPSEEK_1214_UPSTREAM,
      models: [DEEPSEEK_1214_UPSTREAM],
      messages: body.messages,
      max_tokens: body.max_tokens,
      stream: true,
      ...(body.reasoning ? { reasoning: body.reasoning } : {}),
      ...(body.response_format ? { response_format: body.response_format } : {}),
      // Don't let the caller override the platform key's price limits.
    }),
  })
  if (!reply.ok || !reply.body || !reply.headers.get("content-type")?.includes("text/event-stream")) {
    const payload = reply.status === 400 ? await reply.json().catch(() => null) : null
    if (!reply.bodyUsed) await reply.body?.cancel().catch(() => {})
    if (payload?.error?.code === "max_price_exceeded") {
      return Response.json({ code: "max_price_exceeded" }, { status: 400 })
    }
    return new Response(null, { status: reply.ok || reply.status < 400 ? 502 : reply.status })
  }
  return new Response(normalizeGatewayStream(reply.body), { headers: { "Content-Type": "text/event-stream" } })
}
