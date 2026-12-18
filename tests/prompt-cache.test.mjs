import assert from "node:assert/strict"
import { test } from "node:test"

const { injectGatewayCacheControl, supportsGatewayCacheControl } = await import(
  "../lib/orlon/prompt-cache.ts"
)
const { prepareModelMessages } = await import("../lib/orlon/capabilities.ts")

test("supportsGatewayCacheControl matches Claude and Qwen models only", () => {
  assert.equal(supportsGatewayCacheControl("anthropic/claude-sonnet-4-6"), true)
  assert.equal(supportsGatewayCacheControl("claude-opus-4-6"), true)
  assert.equal(supportsGatewayCacheControl("qwen/qwen3-coder-480b"), true)
  assert.equal(supportsGatewayCacheControl("alibaba/qwen-2.5-72b"), true)
  assert.equal(supportsGatewayCacheControl("openai/gpt-5"), false)
  assert.equal(supportsGatewayCacheControl("deepseek/deepseek-v3"), false)
})

test("injectGatewayCacheControl keeps the static prefix stable and advances one cache hint", () => {
  const payload = {
    model: "anthropic/claude-sonnet-4-6",
    tools: [{ type: "function", function: { name: "read" } }],
    messages: [
      { role: "system", content: "S".repeat(300) },
      { role: "user", content: "first" },
      { role: "assistant", content: null, tool_calls: [{ id: "1" }] },
      { role: "tool", tool_call_id: "1", content: "ok" },
      { role: "assistant", content: null, tool_calls: [{ id: "2" }] },
    ],
  }
  const marked = injectGatewayCacheControl(payload, payload.model)
  const tools = marked.tools
  assert.deepEqual(tools[0].cache_control, { type: "ephemeral" })
  const msgs = marked.messages
  assert.ok(Array.isArray(msgs[0].content))
  assert.deepEqual(msgs[0].content[0].cache_control, { type: "ephemeral" })
  assert.deepEqual(msgs[3].content, [{ type: "text", text: "ok", cache_control: { type: "ephemeral" } }])
  assert.equal(msgs[4].content, null)
  const next = injectGatewayCacheControl({ ...payload, messages: [...payload.messages, { role: "user", content: "next" }] }, payload.model)
  assert.equal(JSON.stringify(next.messages[0]), JSON.stringify(msgs[0]))
  assert.deepEqual(next.messages.slice(1, msgs.length), payload.messages.slice(1))
  assert.equal(JSON.stringify(next.tools), JSON.stringify(tools))
})

test("injectGatewayCacheControl preserves client-supplied breakpoints untouched", () => {
  const payload = {
    model: "anthropic/claude-sonnet-4-6",
    messages: [
      {
        role: "system",
        content: [
          { type: "text", text: "S".repeat(300), cache_control: { type: "ephemeral" } },
        ],
      },
      { role: "user", content: "hello" },
    ],
  }
  const out = injectGatewayCacheControl(payload, payload.model)
  assert.strictEqual(out, payload)
})

test("prepareModelMessages strips older attachments & prior UI fences while preserving latest turn", () => {
  const msgs = [
    {
      role: "user",
      content: "Look at this screenshot",
      experimental_attachments: [
        { name: "screen.png", contentType: "image/png", url: "data:image/png;base64,AAAA" },
      ],
    },
    {
      role: "assistant",
      content: "Here is the chart:\n```orlon-ui\n{\"type\":\"chart\"}\n```\nDone.",
    },
    {
      role: "user",
      content: "Now check this new file",
      experimental_attachments: [
        { name: "new.png", contentType: "image/png", url: "data:image/png;base64,BBBB" },
      ],
    },
  ]
  const out = prepareModelMessages(
    msgs,
    { vision: true, reasoning: false, webSearch: false, tools: false, contextWindow: 128_000 },
    "low"
  )
  assert.equal(out[0].experimental_attachments, undefined)
  assert.match(String(out[0].content), /Earlier attachment: screen\.png/)
  assert.doesNotMatch(String(out[1].content), /orlon-ui/)
  assert.equal(out[2].experimental_attachments?.length, 1)
  assert.equal(out[2].experimental_attachments?.[0]?.name, "new.png")
})
