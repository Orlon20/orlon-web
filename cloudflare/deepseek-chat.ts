import { readMartLLMModelState } from "@/lib/admin/martllm-model-store"
import type { GatewayApprovedModel, GatewayModelState } from "@/lib/admin/gateway-model-store"
import { resolveMartLLMApiKey } from "@/lib/martllm-server"
import { MARTLLM_BASE_URL } from "@/lib/martllm"
import { DEEPSEEK_1214_CHAT } from "@/lib/orlon/deepseek-1214"
import { normalizeGatewayStream } from "@/lib/orlon/gateway-stream"
import { withinChatPrice, withMartLLMMaxPrice } from "@/lib/orlon/chat-price"
import { meteredBackupCatalogIds } from "@/lib/orlon/metered-backups"

const TIERS = new Set(["free", "go", "plus", "pro"])

function approvedFromState(state: GatewayModelState, id: string): GatewayApprovedModel | undefined {
  if (!id.startsWith("martllm:")) return undefined
  if (state.removed.includes(id)) return undefined
  return state.approved.find((row) =>
    row.id === id && `martllm:${row.catalogId}` === id && TIERS.has(row.tier) &&
    withinChatPrice(row.inputUsd, row.outputUsd)
  )
}

async function approvedModel(id: string) {
  return approvedFromState(await readMartLLMModelState(), id)
}

export async function deepSeekChatCatalog(request: Request) {
  // Keep the original binding contract for overlapping proxy deployments.
  const id = new URL(request.url).searchParams.get("selected") ?? DEEPSEEK_1214_CHAT
  const row = await approvedModel(id)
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
  if (typeof body?.model !== "string" || !Array.isArray(body.messages) || !body.messages.length ||
      !Number.isSafeInteger(body.max_tokens) || body.max_tokens < 1) {
    return new Response(null, { status: 400 })
  }
  const state = await readMartLLMModelState()
  const row = approvedFromState(state, `martllm:${body.model}`)
  if (!row) return new Response(null, { status: 404 })
  const key = await resolveMartLLMApiKey()
  if (!key) return new Response(null, { status: 503 })
  // MartLLM's key price rules can refuse one model while another approved
  // model can answer; explicit backups keep that fallback inside Orlon's
  // curation and price rails instead of failing the turn.
  const backups = meteredBackupCatalogIds(state.approved, state.removed, row, body.messages)
  const reply = await fetch(`${MARTLLM_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    redirect: "manual",
    signal: request.signal,
    body: JSON.stringify(withMartLLMMaxPrice({
      model: row.catalogId,
      models: [row.catalogId, ...backups],
      messages: body.messages,
      max_tokens: body.max_tokens,
      stream: true,
      ...(body.reasoning ? { reasoning: body.reasoning } : {}),
      ...(body.response_format ? { response_format: body.response_format } : {}),
    }, row.tier)),
  })
  if (!reply.ok || !reply.body || !reply.headers.get("content-type")?.includes("text/event-stream")) {
    const payload = !reply.ok ? await reply.json().catch(() => null) : null
    if (!reply.bodyUsed) await reply.body?.cancel().catch(() => {})
    if (payload?.error?.code === "max_price_exceeded") {
      return Response.json({ code: "max_price_exceeded" }, { status: 400 })
    }
    return new Response(null, { status: reply.ok || reply.status < 400 ? 502 : reply.status })
  }
  return new Response(normalizeGatewayStream(reply.body), { headers: { "Content-Type": "text/event-stream" } })
}
