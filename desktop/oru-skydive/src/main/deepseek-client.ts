import type { AppSettings } from "../shared/types"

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
  onReasoningDelta?: (delta: string) => void
  onToolCallStart?: (name: string) => void
}

export interface DeepSeekCompletionResult {
  content: string
  reasoning: string
  toolCalls: OpenAIToolCall[]
  finishReason: string | null
}

export interface ResolvedEndpoint {
  url: string
  model: string
  headers: Record<string, string>
}

export function resolveDeepSeekEndpoint(
  settings: AppSettings,
  orlonToken: string,
  deviceId: string,
  overrideModel?: string
): ResolvedEndpoint {
  const chosenModel = (overrideModel ?? settings.model).trim()

  if (settings.backendMode === "orlon") {
    if (!orlonToken) {
      throw new Error(
        "Sign in with your Orlon account in Settings (or switch to a GPU Router / MartLLM API key)."
      )
    }
    const origin = settings.orlonOrigin.replace(/\/$/, "")
    // Ensure gateway prefix for /api/orlon/code-chat/chat/completions
    const model =
      chosenModel.startsWith("gpurouter:") || chosenModel.startsWith("martllm:")
        ? chosenModel
        : `gpurouter:${chosenModel}`
    return {
      url: `${origin}/api/orlon/code-chat/chat/completions`,
      model,
      headers: {
        Authorization: `Bearer ${orlonToken}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        "X-Quark-Device": deviceId,
        "X-Orlon-Client": "oru-skydive",
      },
    }
  }

  const key = settings.fallbackApiKey.trim()
  if (!key) {
    throw new Error(
      `Add an API key in Settings for ${settings.backendMode} mode, or switch to Orlon Sign-In.`
    )
  }

  const strippedModel = chosenModel.replace(/^(gpurouter:|martllm:)/, "")
  const baseUrl =
    settings.backendMode === "gpurouter"
      ? "https://gpurouter.io/v1"
      : settings.backendMode === "martllm"
        ? "https://api.martllm.com/v1"
        : settings.customBaseUrl.replace(/\/$/, "")

  return {
    url: `${baseUrl}/chat/completions`,
    model: strippedModel,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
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

export function parseSseDataPayload(line: string): Record<string, unknown> | "[DONE]" | null {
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

export async function streamDeepSeekChat(opts: {
  settings: AppSettings
  orlonToken: string
  deviceId: string
  messages: OpenAIMessage[]
  tools?: OpenAIToolDefinition[]
  overrideModel?: string
  temperature?: number
  maxTokens?: number
  signal?: AbortSignal
  callbacks?: DeepSeekStreamCallbacks
}): Promise<DeepSeekCompletionResult> {
  const endpoint = resolveDeepSeekEndpoint(
    opts.settings,
    opts.orlonToken,
    opts.deviceId,
    opts.overrideModel
  )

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
    let msg = `DeepSeek request failed (${res.status})`
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string } | string }
      if (typeof parsed.error === "string" && parsed.error) msg = parsed.error
      else if (typeof parsed.error === "object" && parsed.error?.message) {
        msg = parsed.error.message
      }
    } catch {
      if (raw.trim()) msg = raw.trim().slice(0, 300)
    }
    throw new Error(msg)
  }

  const contentType = res.headers.get("content-type") ?? ""
  // Handle non-streaming JSON fallback gracefully if a proxy buffers the response.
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
    const reasoning = choice?.message?.reasoning_content ?? ""
    if (reasoning) opts.callbacks?.onReasoningDelta?.(reasoning)
    if (content) opts.callbacks?.onContentDelta?.(content)
    return {
      content,
      reasoning,
      toolCalls: choice?.message?.tool_calls ?? [],
      finishReason: choice?.finish_reason ?? null,
    }
  }

  if (!res.body) {
    throw new Error("Empty response stream from DeepSeek backend.")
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
        if (rChunk) {
          reasoning += rChunk
          opts.callbacks?.onReasoningDelta?.(rChunk)
        }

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
