/**
 * A reply that hits the model's output limit must say so.
 *
 * This runs the same `streamText` + data-stream wiring the chat route uses,
 * against a scripted model, so the ordering of the truncation annotation is
 * proven rather than assumed. A note written after the stream closed would
 * never reach the browser.
 */
import assert from "node:assert/strict"
import { test } from "node:test"

const { streamText, simulateReadableStream, createDataStreamResponse } = await import("ai")
const { parseDataStreamPart } = await import("@ai-sdk/ui-utils")
const { ORLON_ANNOTATION, orlonTurnOf } = await import("../lib/orlon/chat-annotations.ts")
const { annotateTruncation } = await import("../lib/orlon/stream-parts.ts")

function mockModel(finishReason, text = "Half an answer that got cut") {
  return {
    specificationVersion: "v1",
    provider: "mock",
    modelId: "mock",
    defaultObjectGenerationMode: undefined,
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "text-delta", textDelta: text },
          {
            type: "finish",
            finishReason,
            usage: { promptTokens: 10, completionTokens: 5 },
          },
        ],
      }),
    }),
  }
}

async function textOf(stream) {
  const reader = stream.getReader()
  let out = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    out += value
  }
  return out
}

async function run(finishReason) {
  let annotations = []
  const response = createDataStreamResponse({
    execute(writer) {
      const result = streamText({
        model: mockModel(finishReason),
        prompt: "hello",
      })
      writer.merge(
        annotateTruncation(
          result.toDataStream({ experimental_sendFinish: true })
        )
      )
      result.mergeIntoDataStream(writer, { sendSources: true, sendReasoning: false })
    },
  })
  const body = await response.text()
  annotations = body
    .split("\n")
    .filter((line) => line.startsWith("8:"))
    .flatMap((line) => {
      const part = parseDataStreamPart(line)
      return part.type === "message_annotations" ? part.value : []
    })
  return { body, annotations }
}

test("a length-limited reply carries a truncation annotation the app can read", async () => {
  const { body, annotations } = await run("length")
  assert.match(body, /Half an answer/, "the partial text still reaches the reader")
  const turn = orlonTurnOf(annotations)
  assert.equal(turn?.truncated, true, JSON.stringify(annotations))
})

test("a normal reply carries no truncation annotation", async () => {
  const { annotations } = await run("stop")
  assert.equal(orlonTurnOf(annotations)?.truncated, undefined)
})

test("the transform passes ordinary parts through unchanged", async () => {
  const input =
    'f:{"messageId":"m"}\n0:"hello"\n0:" world"\nd:{"finishReason":"stop"}\n'
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(input))
      controller.close()
    },
  })
  const out = await textOf(annotateTruncation(stream))
  assert.equal(out, input)
})

test("a finish part split across chunks is still recognised, once", async () => {
  const parts = [
    '0:"half"\n',
    'e:{"finishReason":"length","isContinued":false}\n',
    'd:{"finishReason":"le',
    'ngth"}\n',
    'd:{"finishReason":"length"}\n',
  ]
  const stream = new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(new TextEncoder().encode(part))
      controller.close()
    },
  })
  const out = await textOf(annotateTruncation(stream))
  const annotations = out
    .split("\n")
    .filter((line) => line.startsWith("8:"))
    .flatMap((line) => {
      const part = parseDataStreamPart(line)
      return part.type === "message_annotations" ? part.value : []
    })
  // Exactly one note, even though two parts report a length stop.
  assert.equal(annotations.length, 1)
  assert.equal(annotations[0].type, "orlon-truncated")
  assert.equal(orlonTurnOf(annotations)?.truncated, true)
})
