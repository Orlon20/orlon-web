import assert from "node:assert/strict"
import { test } from "node:test"
import { normalizeGatewayStream } from "../lib/orlon/gateway-stream.ts"

test("gateway streams keep JSON, tool calls and completion markers despite non-JSON heartbeats", async () => {
  const tool = { choices: [{ delta: { tool_calls: [{ index: 0, id: "call1", function: { name: "check" } }] } }] }
  const text = { choices: [{ delta: { content: "résultat" }, finish_reason: "stop" }] }
  const stream = `: ping\r\n\r\ndata: [PING]\r\n\r\ndata: : keepalive\n\ndata: {\n` +
    `data: "choices":${JSON.stringify(tool.choices)}\n` +
    `data: }\n\ndata: ${JSON.stringify(text)}\n\ndata: [DONE]`
  const source = new ReadableStream({
    start(controller) {
      for (const byte of new TextEncoder().encode(stream)) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  })
  const result = await new Response(normalizeGatewayStream(source)).text()
  assert.equal(result, `data: ${JSON.stringify(tool)}\n\ndata: ${JSON.stringify(text)}\n\ndata: [DONE]\n\n`)
})

test("invalid upstream data becomes a safe, parseable error instead of leaking provider details", async () => {
  const source = new Response("data: vendor private diagnostics\n\n").body
  const result = await new Response(normalizeGatewayStream(source)).text()
  assert.doesNotMatch(result, /vendor private diagnostics/)
  assert.equal(JSON.parse(result.slice(6)).error.code, "invalid_upstream_stream")
})
