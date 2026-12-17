import {
  DEFAULT_ORLON_DEEPSEEK_MODEL,
  ORLON_API_ORIGIN,
  ORLON_WEB_ORIGIN,
} from "../shared/types"

export interface OpenAIMessage {
  role: "system" | "user" | "assistant" | "tool"
  content:
    | string
    | null
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string; detail?: "low" | "high" | "auto" } }
      >
  tool_call_id?: string
  name?: string
  tool_calls?: OpenAIToolCall[]
}

export interface OpenAIToolCall {
  id: string
  type: "function"
  function: {
    name: string
    arguments: string
  }
}

export interface OpenAIToolDefinition {
  type: "function"
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

export interface DeepSeekStreamCallbacks {
  onContentDelta?: (delta: string) => void
  onToolCallStart?: (name: string) => void
}

export interface DeepSeekCompletionResult {
  content: string
  reasoning: string
  toolCalls: OpenAIToolCall[]
  finishReason: string | null
}

export interface CodeCatalogModel {
  id: string
  name?: string
  locked?: boolean
  unlimited?: boolean
}

export interface ResolvedOrlonEndpoint {
  url: string
  model: string
  headers: Record<string, string>
}

/**
 * Picks the exact DeepSeek model served by Orlon Code's live `/api/orlon/code-models`
 * catalog — preferring unlocked DeepSeek V4 Flash, then V3 / Chat, then R1.
 */
export function selectOrlonCodeDeepSeekModel(models: CodeCatalogModel[]): string {
  const deepseek = models.filter(
    (m) =>
      typeof m.id === "string" &&
      /deepseek/i.test(m.id) &&
      m.locked !== true
  )
  if (deepseek.length === 0) return DEFAULT_ORLON_DEEPSEEK_MODEL

  const score = (m: CodeCatalogModel): number => {
    const id = m.id.toLowerCase()
    let s = 50
    if (id.includes("v4-flash") || id.includes("v4")) s = 10
    else if (id.includes("v3") || id.includes("chat")) s = 20
    else if (id.includes("r1")) s = 30
    if (m.unlimited) s -= 2
    return s
  }

  deepseek.sort((a, b) => score(a) - score(b))
  return deepseek[0].id
}

let cachedModel: { tokenPrefix: string; model: string; fetchedAt: number } | null = null
const MODEL_CACHE_MS = 10 * 60 * 1000

export function resetOrlonModelCache(): void {
  cachedModel = null
}

export async function resolveOrlonCodeDeepSeekModel(
  orlonToken: string,
  deviceId: string,
  orlonOrigin = ORLON_WEB_ORIGIN
): Promise<string> {
  const tokenPrefix = orlonToken.slice(0, 12)
  if (
    cachedModel &&
    cachedModel.tokenPrefix === tokenPrefix &&
    Date.now() - cachedModel.fetchedAt < MODEL_CACHE_MS
  ) {
    return cachedModel.model
  }

  try {
    const res = await fetch(`${orlonOrigin.replace(/\/$/, "")}/api/orlon/code-models`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${orlonToken}`,
        "X-Quark-Device": deviceId,
        "X-Orlon-Client": "oru-skydive",
      },
      signal: AbortSignal.timeout(8_000),
    })
    if (res.ok) {
      const payload = (await res.json()) as { data?: CodeCatalogModel[] }
      if (Array.isArray(payload.data) && payload.data.length > 0) {
        const picked = selectOrlonCodeDeepSeekModel(payload.data)
        cachedModel = { tokenPrefix, model: picked, fetchedAt: Date.now() }
        return picked
      }
    }
  } catch {
    // Fall back to Orlon Code's canonical DeepSeek V4 Flash route
  }
  return DEFAULT_ORLON_DEEPSEEK_MODEL
}

export function buildOrlonCodeEndpoint(opts: {
  model: string
  orlonToken: string
  deviceId: string
  orlonOrigin?: string
  orlonApiOrigin?: string
}): ResolvedOrlonEndpoint {
  if (!opts.orlonToken) {
    throw new Error("Sign in to your Orlon account to use Oru.")
  }
  const webOrigin = (opts.orlonOrigin ?? ORLON_WEB_ORIGIN).replace(/\/$/, "")
  const apiOrigin = (opts.orlonApiOrigin ?? ORLON_API_ORIGIN).replace(/\/$/, "")
  const isGateway =
    opts.model.startsWith("gpurouter:") || opts.model.startsWith("martllm:")

  return {
    url: isGateway
      ? `${webOrigin}/api/orlon/code-chat/chat/completions`
      : `${apiOrigin}/v1/code/chat/completions`,
    model: opts.model,
    headers: {
      Authorization: `Bearer ${opts.orlonToken}`,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      "X-Quark-Device": opts.deviceId,
      "X-Orlon-Client": "oru-skydive",
    },
  }
}

export interface ToolCallAccumulator {
  index: number
  id: string
  name: string
  arguments: string
}

export function mergeToolCallDeltas(
  map: Map<number, ToolCallAccumulator>,
  deltas: Array<{
    index?: number
    id?: string
    function?: { name?: string; arguments?: string }
  }>,
  onToolCallStart?: (name: string) => void
): void {
  for (const delta of deltas) {
    const idx = typeof delta.index === "number" ? delta.index : 0
    let entry = map.get(idx)
    if (!entry) {
      entry = {
        index: idx,
        id: delta.id || `call_${idx}_${Date.now()}`,
        name: "",
        arguments: "",
      }
      map.set(idx, entry)
    }
    if (delta.id) entry.id = delta.id
    if (delta.function?.name) {
      const wasEmpty = entry.name.length === 0
      entry.name += delta.function.name
      if (wasEmpty && onToolCallStart) onToolCallStart(entry.name)
    }
    if (delta.function?.arguments) {
      entry.arguments += delta.function.arguments
    }
  }
}

export function finalizeToolCalls(
  map: Map<number, ToolCallAccumulator>
): OpenAIToolCall[] {
  return [...map.values()]
    .sort((a, b) => a.index - b.index)
    .filter((t) => t.name.trim().length > 0)
    .map((t) => ({
      id: t.id,
      type: "function",
      function: {
        name: t.name.trim(),
        arguments: t.arguments.trim() || "{}",
      },
    }))
}

export function parseSseDataPayload(
  line: string
): Record<string, unknown> | "[DONE]" | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith("data:")) return null
  const payload = trimmed.slice(5).trim()
  if (!payload) return null
  if (payload === "[DONE]") return "[DONE]"
  try {
    return JSON.parse(payload) as Record<string, unknown>
  } catch {
    return null
  }
}

export async function streamOrlonDeepSeek(opts: {
  orlonToken: string
  deviceId: string
  messages: OpenAIMessage[]
  tools?: OpenAIToolDefinition[]
  temperature?: number
  maxTokens?: number
  signal?: AbortSignal
  callbacks?: DeepSeekStreamCallbacks
}): Promise<DeepSeekCompletionResult> {
  if (!opts.orlonToken) {
    throw new Error("Sign in to your Orlon account to continue.")
  }

  const model = await resolveOrlonCodeDeepSeekModel(opts.orlonToken, opts.deviceId)
  const endpoint = buildOrlonCodeEndpoint({
    model,
    orlonToken: opts.orlonToken,
    deviceId: opts.deviceId,
  })

  const body: Record<string, unknown> = {
    model: endpoint.model,
    messages: opts.messages,
    stream: true,
    temperature: opts.temperature ?? 0.25,
    max_tokens: opts.maxTokens ?? 2048,
  }
  if (opts.tools && opts.tools.length > 0) {
    body.tools = opts.tools
    body.tool_choice = "auto"
  }

  const res = await fetch(endpoint.url, {
    method: "POST",
    headers: endpoint.headers,
    body: JSON.stringify(body),
    signal: opts.signal,
  })

  if (!res.ok) {
    const raw = await res.text().catch(() => "")
    let msg = "Oru couldn't finish that request. Try again in a moment."
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string } | string }
      if (typeof parsed.error === "string" && parsed.error) msg = parsed.error
      else if (typeof parsed.error === "object" && parsed.error?.message) {
        msg = parsed.error.message
      }
    } catch {
      // keep calm public message
    }
    throw new Error(msg)
  }

  const contentType = res.headers.get("content-type") ?? ""
  if (contentType.includes("application/json")) {
    const json = (await res.json()) as {
      choices?: Array<{
        finish_reason?: string | null
        message?: {
          content?: string | null
          reasoning_content?: string | null
          tool_calls?: OpenAIToolCall[]
        }
      }>
    }
    const choice = json.choices?.[0]
    const content = choice?.message?.content ?? ""
    if (content) opts.callbacks?.onContentDelta?.(content)
    return {
      content,
      reasoning: choice?.message?.reasoning_content ?? "",
      toolCalls: choice?.message?.tool_calls ?? [],
      finishReason: choice?.finish_reason ?? null,
    }
  }

  if (!res.body) {
    throw new Error("Empty response from Orlon.")
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder("utf-8")
  let buffer = ""
  let content = ""
  let reasoning = ""
  let finishReason: string | null = null
  const toolMap = new Map<number, ToolCallAccumulator>()

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ""

      for (const line of lines) {
        const parsed = parseSseDataPayload(line)
        if (!parsed || parsed === "[DONE]") continue
        const choices = Array.isArray(parsed.choices)
          ? (parsed.choices as Array<{
              finish_reason?: string | null
              delta?: {
                content?: string | null
                reasoning_content?: string | null
                reasoning?: string | null
                tool_calls?: Array<{
                  index?: number
                  id?: string
                  function?: { name?: string; arguments?: string }
                }>
              }
            }>)
          : []
        const choice = choices[0]
        if (!choice) continue
        if (choice.finish_reason) finishReason = choice.finish_reason

        const delta = choice.delta
        if (!delta) continue

        const rChunk =
          typeof delta.reasoning_content === "string"
            ? delta.reasoning_content
            : typeof delta.reasoning === "string"
              ? delta.reasoning
              : ""
        if (rChunk) reasoning += rChunk

        if (typeof delta.content === "string" && delta.content) {
          content += delta.content
          opts.callbacks?.onContentDelta?.(delta.content)
        }

        if (Array.isArray(delta.tool_calls) && delta.tool_calls.length > 0) {
          mergeToolCallDeltas(toolMap, delta.tool_calls, opts.callbacks?.onToolCallStart)
        }
      }
    }
  } finally {
    reader.releaseLock()
  }

  return {
    content,
    reasoning,
    toolCalls: finalizeToolCalls(toolMap),
    finishReason,
  }
}
