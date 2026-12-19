/**
 * An empty answer must not reach the person as a dead end.
 *
 * Measured live: orlon/auto can spend the whole output budget on hidden
 * reasoning and report `finish: length` with no content at all. The pipeline
 * now retries once at low effort, replacing the first attempt in Orlon's copy
 * so the question and the charge stay single.
 */
import assert from "node:assert/strict"
import { test } from "node:test"

const { orlonPipelineStream } = await import("../app/api/chat/orlon-pipeline.ts")
const { orlonTurnOf } = await import("../lib/orlon/chat-annotations.ts")

const frame = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
const annotations = (body) =>
  body
    .split("\n")
    .filter((line) => line.startsWith("8:"))
    .flatMap((line) => JSON.parse(line.slice(2)))
const textOf = (body) =>
  body
    .split("\n")
    .filter((line) => line.startsWith("0:"))
    .map((line) => JSON.parse(line.slice(2)))
    .join("")

const options = {
  model: "martllm:z-ai/glm-5.3-flash",
  web: true,
  messages: [{ role: "user", content: "Write a Python function that reverses a list." }],
}

/** A conversation that answers the first attempt with nothing, then properly. */
function scripted({ firstContent = "", retryOk = true } = {}) {
  const calls = []
  return {
    calls,
    fetch: async (input, init) => {
      const url = new URL(String(typeof input === "string" ? input : input.url))
      if (url.pathname.endsWith("/truncate")) {
        calls.push({ kind: "truncate" })
        return Response.json({ ok: true })
      }
      const body = JSON.parse(init.body)
      calls.push({ kind: "chat", effort: body.effort ?? null, conversation: body.conversation_id ?? null })
      if (calls.filter((c) => c.kind === "chat").length === 1) {
        return new Response(
          frame("meta", { conversation_id: "c-1", user_message_id: "u-1" }) +
            frame("done", { content: firstContent, searched: false })
        )
      }
      if (!retryOk) return Response.json({ error: "boom" }, { status: 500 })
      return new Response(
        frame("meta", { conversation_id: "c-1", user_message_id: "u-2" }) +
          frame("delta", { text: "def reverse(items):\n    return items[::-1]" }) +
          frame("done", { content: "def reverse(items):\n    return items[::-1]", searched: false })
      )
    },
  }
}

test("an empty answer is retried once at low effort and replaced", async (t) => {
  const script = scripted()
  t.mock.method(globalThis, "fetch", script.fetch)
  const result = await orlonPipelineStream({
    ...options,
    request: new Request("http://localhost:3100/api/chat"),
  })
  const body = await result.response.text()

  const chats = script.calls.filter((c) => c.kind === "chat")
  assert.equal(chats.length, 2, "exactly one retry")
  assert.equal(chats[1].effort, "low", "the retry lowers effort so it can finish")
  assert.equal(script.calls.filter((c) => c.kind === "truncate").length, 1)
  // The retry reuses the same conversation: one question, one answer.
  assert.equal(chats[1].conversation, "c-1")

  assert.match(textOf(body), /return items/)
  const turn = orlonTurnOf(annotations(body))
  assert.equal(turn?.searched, false)
  assert.ok(!turn?.cutAt, "an empty first attempt needs no cut marker")
})

test("the retry is announced, not silent", async (t) => {
  const script = scripted()
  t.mock.method(globalThis, "fetch", script.fetch)
  const result = await orlonPipelineStream({
    ...options,
    request: new Request("http://localhost:3100/api/chat"),
  })
  const body = await result.response.text()
  const steps = annotations(body).flatMap((a) => (a.step ? [a.step] : []))
  assert.ok(steps.some((s) => s.id === "retry" && s.state === "active"))
  assert.ok(steps.some((s) => s.id === "retry" && s.state === "completed"))
})

test("a failed retry leaves an honest empty state, not a fake answer", async (t) => {
  const script = scripted({ retryOk: false })
  t.mock.method(globalThis, "fetch", script.fetch)
  const result = await orlonPipelineStream({
    ...options,
    request: new Request("http://localhost:3100/api/chat"),
  })
  const body = await result.response.text()
  assert.equal(textOf(body), "")
  const steps = annotations(body).flatMap((a) => (a.step ? [a.step] : []))
  assert.ok(steps.some((s) => s.id === "retry" && s.state === "failed"))
})

test("a normal answer is never retried", async (t) => {
  const script = scripted({ firstContent: "Here is the function you asked for." })
  t.mock.method(globalThis, "fetch", script.fetch)
  const result = await orlonPipelineStream({
    ...options,
    request: new Request("http://localhost:3100/api/chat"),
  })
  await result.response.text()
  assert.equal(script.calls.filter((c) => c.kind === "chat").length, 1)
})

test("a slow empty answer is not retried", async (t) => {
  // Measured live: a route that spends its whole budget on hidden reasoning
  // returns nothing after about twelve seconds, and the same question at low
  // effort on the same route returns nothing again. Retrying would double the
  // wait to reach the same error, so a slow empty answer is reported at once.
  const calls = []
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(String(typeof input === "string" ? input : input.url))
    if (url.pathname.endsWith("/truncate")) return Response.json({ ok: true })
    calls.push("chat")
    const body = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder()
        controller.enqueue(
          encoder.encode(
            frame("meta", { conversation_id: "c-1", user_message_id: "u-1" })
          )
        )
        // The route thinks for longer than the retry budget, then gives up.
        await new Promise((resolve) => setTimeout(resolve, 40))
        controller.enqueue(encoder.encode(frame("done", { content: "", searched: false })))
        controller.close()
      },
    })
    return new Response(body)
  })
  const result = await orlonPipelineStream({
    ...options,
    emptyRetryBudgetMs: 10,
    request: new Request("http://localhost:3100/api/chat"),
  })
  await result.response.text()
  assert.equal(calls.length, 1)
})
