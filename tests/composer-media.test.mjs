import assert from "node:assert/strict"
import { test } from "node:test"
// The CSRF secret is read lazily and fail-closed now: tests must set one.
process.env.CSRF_SECRET ||= "test-secret-for-composer-media-32chars"
import { chatImage } from "../app/api/chat/image.ts"
import { streamBuild } from "../lib/create3d/api.ts"
import { wantsImage } from "../lib/create-image/intent.ts"
import { generateCsrfToken } from "../lib/csrf.ts"
import { pastedTextFile } from "../lib/orlon/attachments.ts"

test("only direct image requests choose the image tool automatically", () => {
  assert.ok(wantsImage("Create a calm editorial illustration of a reading nook"))
  assert.ok(wantsImage("Please generate a photo of a mountain"))
  assert.equal(wantsImage("Draw a conclusion from this report"), false)
  assert.equal(wantsImage("Create a prompt for an image"), false)
  assert.equal(wantsImage("Make an image generator in JavaScript"), false)
})

test("long paste files keep their exact content and use a recognized extension", async () => {
  const js = "const answer = 42;\n".repeat(150)
  const md = "# A document\n\n".repeat(150)
  assert.equal(pastedTextFile("A short message"), null)
  assert.equal(pastedTextFile(js)?.name, "pasted-content.js")
  assert.equal(pastedTextFile(md)?.name, "pasted-content.md")
  assert.equal(pastedTextFile(js, "typescript")?.name, "pasted-content.ts")
  assert.equal(await pastedTextFile(js)?.text(), js)
  assert.equal(pastedTextFile("a".repeat(200_001)), null)
})

test("3D reads CRLF events across chunks and joins multiline SSE data", async (t) => {
  const original = globalThis.document
  globalThis.document = { cookie: "" }
  t.after(() => {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  })
  const encoder = new TextEncoder()
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            for (const chunk of [
              'event:status\r\ndata: {"text":"Building"}\r',
              '\n\r\nevent: done\r\ndata: {"name": "Lamp",\r\n',
              'data: "parts": []}\r\n\r\n',
            ])
              controller.enqueue(encoder.encode(chunk))
            controller.close()
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } }
      )
  )
  const events = []
  await streamBuild(
    { prompt: "A lamp" },
    (event) => events.push(event),
    new AbortController().signal
  )
  assert.deepEqual(events, [
    { kind: "status", text: "Building" },
    { kind: "done", name: "Lamp", parts: [] },
  ])
})

test("chat image generation uses the image service and returns a typed result", async (t) => {
  const conversation = "a0000000-0000-4000-a000-000000000000"
  const job = "b0000000-0000-4000-a000-000000000000"
  const id = "a".repeat(32)
  const csrf = generateCsrfToken()
  const requests = []
  let finishImage
  const rendering = new Promise((resolve) => { finishImage = resolve })
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const path = new URL(input).pathname
    requests.push([path, JSON.parse(init.body)])
    if (path === "/api/conversations")
      return Response.json({ id: conversation })
    assert.equal(path, "/api/images")
    await rendering
    return Response.json({ id, title: "Blue vase" })
  })
  const response = await chatImage(
    new Request("http://localhost:3100/api/chat", {
      method: "POST",
      headers: {
        Origin: "http://localhost:3100",
        Cookie: `csrf_token=${encodeURIComponent(csrf)}`,
        "x-csrf-token": csrf,
      },
    }),
    "Create a blue vase",
    job
  )
  assert.equal(response.status, 200)
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  const first = await reader.read()
  assert.match(first.value, /"phase":"creation","state":"active"/)
  finishImage()
  let body = first.value
  for (;;) {
    const next = await reader.read()
    if (next.done) break
    body += next.value
  }
  assert.deepEqual(requests, [
    ["/api/conversations", {}],
    [
      "/api/images",
      { conversation_id: conversation, job, prompt: "Create a blue vase" },
    ],
  ])
  assert.match(body, /orlon-generated-image/)
  assert.match(body, new RegExp(id))
  assert.match(body, /Image generated/)
})
