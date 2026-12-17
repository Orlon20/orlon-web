/** Keep OpenAI JSON frames and [DONE]; discard gateway heartbeat data. */
export function normalizeGatewayStream(body: ReadableStream<Uint8Array>) {
  let buffer = ""
  let data: string[] = []
  const emitFrame = (payload: string, controller: TransformStreamDefaultController<string>) => {
    if (!payload || /^(?:\[?ping\]?|\[?keep[- ]?alive\]?|:\s*.*)$/i.test(payload) || payload === "null") return true
    if (payload === "[DONE]") {
      controller.enqueue("data: [DONE]\n\n")
      return true
    }
    try {
      const chunk = JSON.parse(payload)
      if (chunk && typeof chunk === "object" && !Array.isArray(chunk)) {
        controller.enqueue(`data: ${JSON.stringify(chunk)}\n\n`)
        return true
      }
    } catch {
      // Don't forward provider diagnostics that aren't OpenAI JSON.
    }
    return false
  }
  const emit = (controller: TransformStreamDefaultController<string>) => {
    if (!data.length) return
    const payload = data.join("\n").trim()
    data = []
    if (!emitFrame(payload, controller)) {
      controller.enqueue('data: {"error":{"message":"The model sent an invalid response.","code":"invalid_upstream_stream","type":"orlon_error"}}\n\n')
    }
  }
  const line = (value: string, controller: TransformStreamDefaultController<string>) => {
    if (!value) emit(controller)
    else if (value === "data" || value.startsWith("data:")) {
      const payload = value.slice(5).replace(/^ /, "")
      // MartLLM sometimes sends self-contained JSON lines without blank SSE separators.
      // Keep buffering partial JSON so standard multiline SSE frames still work.
      if (data.length || !emitFrame(payload.trim(), controller)) data.push(payload)
    }
  }
  return body.pipeThrough(new TextDecoderStream()).pipeThrough(new TransformStream<string, string>({
    transform(chunk, controller) {
      const lines = (buffer + chunk).split("\n")
      buffer = lines.pop() ?? ""
      for (const value of lines) line(value.replace(/\r$/, ""), controller)
    },
    flush(controller) {
      if (buffer) line(buffer.replace(/\r$/, ""), controller)
      emit(controller)
    },
  })).pipeThrough(new TextEncoderStream())
}
