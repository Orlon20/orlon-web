/**
 * The model's private thinking never becomes the visible answer.
 *
 * Upstreams stream chain-of-thought in their own channel: named SSE events
 * (`event: reasoning`, `event: thinking`) and sibling delta fields
 * (`reasoning_content`, `reasoning`). Only `content` on a normal event is the
 * answer, so both paths are checked here with a stubbed upstream.
 */
import assert from "node:assert/strict"
import { test } from "node:test"

const { orlonChatStream } = await import("../app/api/chat/orlon.ts")
const { orlonPipelineStream } = await import("../app/api/chat/orlon-pipeline.ts")

const encoder = new TextEncoder()

function sse(chunks) {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(
          encoder.encode(
            typeof chunk === "string"
              ? chunk
              : `data: ${JSON.stringify(chunk)}\n\n`
          )
        )
      }
      controller.close()
    },
  })
}

const delta = (value) => ({
  choices: [{ delta: value, finish_reason: null }],
})
const finish = (reason = "stop") => ({
  choices: [{ delta: {}, finish_reason: reason }],
  usage: { prompt_tokens: 10, completion_tokens: 5 },
})

async function readStream(response) {
  const text = await response.text()
  const parts = []
  for (const line of text.split("\n").filter(Boolean)) {
    const match = /^(\d+|[\w-]+):(.*)$/.exec(line)
    if (!match) continue
    const [, type, body] = match
    try {
      parts.push({ type, value: JSON.parse(body) })
    } catch {
      parts.push({ type, value: body })
    }
  }
  return {
    text: parts
      .filter((p) => p.type === "0")
      .map((p) => p.value)
      .join(""),
    errors: parts.filter((p) => p.type === "3").map((p) => p.value),
  }
}

function request() {
  return new Request("https://orlon.org/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  })
}

function withUpstream(handler, run) {
  return async (t) => {
    const original = globalThis.fetch
    t.mock.method(globalThis, "fetch", async (input, init) => {
      const url = String(typeof input === "string" ? input : input.url)
      if (url.endsWith("/v1/auth/guest")) {
        return Response.json({ token: "guest-token-0000000000", left: 10 })
      }
      return handler(url, init)
    })
    try {
      await run()
    } finally {
      globalThis.fetch = original
    }
  }
}

const base = {
  model: "martllm:z-ai/glm-5.3-flash",
  messages: [{ role: "user", content: "hello there" }],
}

test(
  "a named reasoning event is not written as answer text",
  withUpstream(
    async () =>
      new Response(
        sse([
          `event: reasoning\ndata: ${JSON.stringify(
            delta({ content: "Let me think about this..." })
          )}\n\n`,
          `event: thinking\ndata: ${JSON.stringify(
            delta({ content: "The user probably means..." })
          )}\n\n`,
          delta({ content: "Paris is the capital." }),
          finish(),
          "[DONE]\n\n",
        ]),
        { status: 200, headers: { "content-type": "text/event-stream" } }
      ),
    async () => {
      const result = await orlonChatStream({ ...base, request: request() })
      assert.equal(result.type, "response")
      const out = await readStream(result.response)
      assert.equal(out.text, "Paris is the capital.")
      assert.equal(out.errors.length, 0)
    }
  )
)

test(
  "the event name resets after a blank line",
  withUpstream(
    async () =>
      new Response(
        sse([
          `event: reasoning\ndata: ${JSON.stringify(
            delta({ content: "hidden" })
          )}\n\n`,
          delta({ content: "visible" }),
          finish(),
          "[DONE]\n\n",
        ]),
        { status: 200, headers: { "content-type": "text/event-stream" } }
      ),
    async () => {
      const result = await orlonChatStream({ ...base, request: request() })
      const out = await readStream(result.response)
      assert.equal(out.text, "visible")
    }
  )
)

test(
  "reasoning delta fields are ignored, content is kept",
  withUpstream(
    async () =>
      new Response(
        sse([
          delta({ reasoning_content: "private chain" }),
          delta({ reasoning: "more private chain" }),
          delta({ thinking: "still private" }),
          delta({ content: "The answer." }),
          finish(),
          "[DONE]\n\n",
        ]),
        { status: 200, headers: { "content-type": "text/event-stream" } }
      ),
    async () => {
      const result = await orlonChatStream({ ...base, request: request() })
      const out = await readStream(result.response)
      assert.equal(out.text, "The answer.")
    }
  )
)

const frame = (event, data) =>
  `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
const textOf = (body) =>
  body
    .split("\n")
    .filter((line) => line.startsWith("0:"))
    .map((line) => JSON.parse(line.slice(2)))
    .join("")

test("pipeline reasoning frames never reach the answer", async (t) => {
  const fixture =
    frame("reasoning", { text: "private plan" }) +
    frame("thinking", delta({ content: "private step" })) +
    frame("analysis", { content: "private analysis" }) +
    frame("delta", { text: "Public answer." }) +
    frame("done", { content: "Public answer." })
  t.mock.method(globalThis, "fetch", async () => new Response(fixture))
  const result = await orlonPipelineStream({
    model: "martllm:z-ai/glm-5.3-flash",
    messages: [{ role: "user", content: "Say something" }],
    request: request(),
  })
  assert.equal(result.type, "response")
  const body = await result.response.text()
  assert.equal(textOf(body), "Public answer.")
  assert.doesNotMatch(body, /private/)
})
