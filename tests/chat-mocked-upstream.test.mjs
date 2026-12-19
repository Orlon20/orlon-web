/**
 * The direct chat path against a mocked Orlon upstream.
 *
 * This is the path used when the private pipeline binding is missing or
 * unreachable, and it is where a person is most likely to meet a raw provider
 * failure. The upstream is stubbed so every branch is deterministic: a normal
 * stream, an HTTP error, a stream that dies halfway, an in-band error chunk,
 * and a reply that never finishes. No network and no real model are involved.
 */
import assert from "node:assert/strict"
import { test } from "node:test"

const { orlonChatStream } = await import("../app/api/chat/orlon.ts")

const encoder = new TextEncoder()

function sse(chunks) {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(
          encoder.encode(
            typeof chunk === "string" ? chunk : `data: ${JSON.stringify(chunk)}\n\n`
          )
        )
      }
      controller.close()
    },
  })
}

const delta = (text) => ({ choices: [{ delta: { content: text }, finish_reason: null }] })
const finish = (reason = "stop") => ({
  choices: [{ delta: {}, finish_reason: reason }],
  usage: { prompt_tokens: 10, completion_tokens: 5 },
})

/** Capture every part of the data stream the route writes back. */
async function readStream(response) {
  const text = await response.text()
  const lines = text.split("\n").filter(Boolean)
  const parts = []
  for (const line of lines) {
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
    text: parts.filter((p) => p.type === "0").map((p) => p.value).join(""),
    parts,
    errors: parts.filter((p) => p.type === "3").map((p) => p.value),
    annotations: parts.filter((p) => p.type === "8").map((p) => p.value),
  }
}

function request(body = {}) {
  return new Request("https://orlon.org/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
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
  request: request(),
}

test(
  "a normal stream becomes text, an activity step and a finish",
  withUpstream(
    async () => new Response(sse([delta("Hi "), delta("there."), finish(), "[DONE]\n\n"]), {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    }),
    async () => {
      const result = await orlonChatStream({ ...base, request: request() })
      assert.equal(result.type, "response")
      const out = await readStream(result.response)
      assert.equal(out.text, "Hi there.")
      assert.equal(out.errors.length, 0)
      const finishPart = out.parts.find((p) => p.type === "d")
      assert.equal(finishPart?.value.finishReason, "stop")
      assert.equal(finishPart?.value.usage?.promptTokens, 10)
    }
  )
)

test(
  "an upstream HTTP error keeps its message and code",
  withUpstream(
    async () =>
      Response.json(
        { error: { message: "You have used today's messages.", code: "DAILY_LIMIT_REACHED" } },
        { status: 429 }
      ),
    async () => {
      const result = await orlonChatStream({ ...base, request: request() })
      assert.equal(result.type, "error")
      assert.equal(result.status, 429)
      assert.equal(result.code, "DAILY_LIMIT_REACHED")
      assert.match(result.message, /used today/i)
    }
  )
)

test(
  "a stream that dies halfway is reported, not passed off as complete",
  withUpstream(
    async () => new Response(sse([delta("Partial answer")]), {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    }),
    async () => {
      const result = await orlonChatStream({ ...base, request: request() })
      assert.equal(result.type, "response")
      const out = await readStream(result.response)
      // The partial text reached the reader...
      assert.equal(out.text, "Partial answer")
      // ...and the failure is explicit rather than a silent, fake finish.
      assert.ok(out.errors.length > 0, "expected an error part")
      assert.equal(out.parts.find((p) => p.type === "d"), undefined)
    }
  )
)

test(
  "an in-band error chunk is surfaced",
  withUpstream(
    async () =>
      new Response(sse([delta("Start"), { error: "The model stopped answering." }]), {
        status: 200,
        headers: { "content-type": "text/event-stream" },
      }),
    async () => {
      const result = await orlonChatStream({ ...base, request: request() })
      const out = await readStream(result.response)
      assert.ok(out.errors.length > 0)
      assert.match(String(out.errors[0]), /model stopped answering/i)
    }
  )
)

test(
  "an empty upstream body is an error, not an empty reply",
  withUpstream(
    async () => new Response(null, { status: 200 }),
    async () => {
      const result = await orlonChatStream({ ...base, request: request() })
      assert.equal(result.type, "error")
      assert.equal(result.status, 502)
    }
  )
)

test(
  "a refusal from the upstream is not retried into a second charge",
  withUpstream(
    async (_url, init) => {
      const body = JSON.parse(init.body)
      // The route must never invent a conversation id or resend blindly.
      assert.equal(body.conversation_id, undefined)
      return Response.json({ error: "Sign in to continue." }, { status: 401 })
    },
    async () => {
      const result = await orlonChatStream({ ...base, request: request() })
      assert.equal(result.type, "error")
      assert.equal(result.status, 401)
    }
  )
)

test("the prompt sent upstream is two stable system turns plus history", async (t) => {
  let sent
  const original = globalThis.fetch
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = String(typeof input === "string" ? input : input.url)
    if (url.endsWith("/v1/auth/guest")) {
      return Response.json({ token: "guest-token-0000000000", left: 10 })
    }
    sent = JSON.parse(init.body)
    return new Response(sse([delta("ok"), finish(), "[DONE]\n\n"]), {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    })
  })
  try {
    const result = await orlonChatStream({
      ...base,
      messages: [
        { role: "user", content: "write a tagline" },
        { role: "assistant", content: "Tea, but calm." },
        { role: "user", content: "make it shorter" },
      ],
      contextBrief: "This turn revises your previous answer.",
      request: request(),
    })
    assert.equal(result.type, "response")
    await readStream(result.response)
    const systems = sent.messages.filter((m) => m.role === "system")
    // A cacheable standing turn, then one turn-specific turn.
    assert.equal(systems.length, 2)
    assert.match(systems[0].content, /honest, helpful assistant/)
    assert.match(systems[1].content, /revises your previous answer/)
    assert.equal(sent.messages.at(-1).role, "user")
    assert.equal(sent.max_tokens, 8192)
  } finally {
    globalThis.fetch = original
  }
})
