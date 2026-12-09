import assert from "node:assert/strict"
import { test } from "node:test"

const { backupMessages, textFromWorkersLine, workersAiDataStream, WORKERS_AI_BACKUP_CATALOG_ID } =
  await import("../lib/orlon/workers-ai-backup.ts")

test("both Workers AI stream shapes give their text", () => {
  assert.equal(textFromWorkersLine('data: {"response":"Hel"}'), "Hel")
  assert.equal(textFromWorkersLine('data: {"choices":[{"delta":{"content":"lo"}}]}'), "lo")
  assert.equal(textFromWorkersLine('data: {"choices":[{"delta":{"reasoning_content":"hmm"}}]}'), null)
  assert.equal(textFromWorkersLine("data: [DONE]"), null)
  assert.equal(textFromWorkersLine(": keep-alive"), null)
})

test("the conversation becomes plain recent turns under Orlon's brief", () => {
  const out = backupMessages(
    [
      { role: "user", content: [{ type: "text", text: "hi" }, { type: "image", image: "x" }] },
      { role: "assistant", content: "Hello" },
      { role: "tool", content: "ignored" },
      { role: "user", content: "  what is a mutex?  " },
    ],
    "Answer in British English"
  )
  assert.equal(out[0].role, "system")
  assert.match(out[0].content, /British English/)
  assert.deepEqual(out.slice(1), [
    { role: "user", content: "hi" },
    { role: "assistant", content: "Hello" },
    { role: "user", content: "what is a mutex?" },
  ])
})

test("the stream becomes a data stream: model annotation, text, finish", async () => {
  const sse = [
    'data: {"response":"A mutex"}\n',
    'data: {"choices":[{"delta":{"content":" locks"}}]}\n',
    "data: [DONE]\n",
  ]
  const source = new ReadableStream({
    start(c) {
      for (const s of sse) c.enqueue(new TextEncoder().encode(s))
      c.close()
    },
  })
  const text = await new Response(workersAiDataStream(source)).text()
  const lines = text.trim().split("\n")
  assert.ok(lines[0].startsWith("8:") && lines[0].includes(WORKERS_AI_BACKUP_CATALOG_ID))
  assert.deepEqual(lines.slice(1, 3), ['0:"A mutex"', '0:" locks"'])
  assert.ok(lines[3].startsWith("d:"))
})
