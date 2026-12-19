import assert from "node:assert/strict"
import { test } from "node:test"
import { orlonPipelineStream, recapOf } from "../app/api/chat/orlon-pipeline.ts"
import { DEEPSEEK_1214_CHAT } from "../lib/orlon/deepseek-1214.ts"

test("the saved chat pipeline forwards the exact model and disables upstream substitution when requested", async (t) => {
  t.mock.method(globalThis, "fetch", async (input, init) => {
    assert.equal(new URL(input).pathname, "/api/chat/stream")
    const body = JSON.parse(init.body)
    assert.equal(body.model, DEEPSEEK_1214_CHAT)
    assert.equal(body.allow_model_fallback, false)
    return new Response('event: delta\ndata: {"text":"OK"}\n\nevent: done\ndata: {"finish":"stop"}\n\n', {
      headers: { "content-type": "text/event-stream" },
    })
  })
  const result = await orlonPipelineStream({
    request: new Request("http://localhost:3100/api/chat"),
    model: DEEPSEEK_1214_CHAT,
    allowModelFallback: false,
    messages: [{ role: "user", content: "Reply with OK." }],
  })
  assert.equal(result.type, "response")
  assert.match(await result.response.text(), /0:"OK"/)
})

test("restoring history keeps the first goal and newest details within budget", () => {
  const original = { role: "user", content: "Plan a museum exhibit." }
  const history = Array.from({ length: 13 }, (_, i) => ({
    role: i % 2 ? "user" : "assistant",
    content: `Start ${i} ${"detail ".repeat(300)} End ${i}`,
  }))
  const messages = [
    original, ...history,
    { role: "user", content: "Latest request only" },
    { role: "assistant", content: "A trailing reply" },
  ]
  const recap = recapOf(messages, messages.length - 2)
  assert.match(recap, /Original request: Plan a museum exhibit/)
  assert.match(recap, /Start 12[\s\S]*End 12/)
  assert.doesNotMatch(recap, /Latest request only|A trailing reply/)
  assert.ok(recap.length <= 9000)
})

for (const [mode, options, expected] of [
  // A shown answer is never taken back and redone (it wiped the reply and
  // doubled the wait); an honest "could not verify" stands.
  ["automatic", { web: true }, ["auto"]],
  ["standard", { web: true, depth: "standard" }, ["standard"]],
  ["quick", { web: true, depth: "quick" }, ["quick"]],
  ["disabled", { web: false }, ["auto"]],
]) {
  test(`${mode} search never redoes an answer it already showed`, async (t) => {
    const calls = []
    const conversationId = "a0000000-0000-4000-a000-000000000000"
    const stream = (event, data) => `event: ${event}\r\ndata: ${JSON.stringify(data)}\r\n\r\n`
    t.mock.method(globalThis, "fetch", async (input, init) => {
      if (String(input).endsWith("/truncate")) {
        calls.push("truncate")
        return Response.json({})
      }
      const body = JSON.parse(init.body)
      calls.push(body.research_depth ?? "auto")
      const text = body.research_depth === "research" ? "The official total is 42." : "I could not verify the total."
      return new Response(
        stream("meta", { conversation_id: conversationId, user_message_id: "user-01" }) +
        stream("delta", { text }) +
        stream("done", { conversation_id: conversationId, content: text, searched: true }),
        { headers: { "content-type": "text/event-stream" } }
      )
    })
    const result = await orlonPipelineStream({
      request: new Request("http://localhost:3100/api/chat"),
      model: "martllm:z-ai/glm-5.3-flash",
      messages: [{ role: "user", content: "What is the latest total?" }],
      ...options,
    })
    assert.equal(result.type, "response")
    const body = await result.response.text()
    assert.deepEqual(calls, expected)
    assert.match(body, expected.length === 1 ? /could not verify/ : /official total is 42/)
  })
}
