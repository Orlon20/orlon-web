import assert from "node:assert/strict"
import { test } from "node:test"

process.env.CSRF_SECRET = "legacy-chat-route-test-secret"

const { generateCsrfToken } = await import("../lib/csrf.ts")
const { POST } = await import("../app/api/orlon/legacy-chats/route.ts")

const token = "a".repeat(40)
const device = "b".repeat(32)
const csrf = generateCsrfToken()

function request(cookie = "") {
  return new Request("http://localhost/api/orlon/legacy-chats", {
    method: "POST",
    headers: {
      cookie,
      origin: "http://localhost",
      "x-forwarded-host": "localhost",
      "x-csrf-token": csrf,
    },
  })
}

test("legacy chat import pulls the account sync and never trusts bad turns", async () => {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    calls.push(url)
    if (url.endsWith("/v1/auth/me")) {
      return Response.json({
        user: { username: "tester", plan: "free", planKnown: true },
      })
    }
    if (url.endsWith("/api/sync/run")) {
      return Response.json({ pushed: 1, pulled: 0 })
    }
    if (url.endsWith("/v1/sync")) {
      const body = JSON.parse(String(init?.body || "{}"))
      if (body.since > 0)
        return Response.json({ seq: 1, changes: [], more: false })
      return Response.json({
        seq: 1,
        more: false,
        changes: [
          {
            id: "old-chat-1",
            updated: Date.parse("2026-11-20T12:00:00.000Z"),
            data: JSON.stringify({
              id: "old-chat-1",
              title: "Old chat",
              messages: [
                { role: "user", content: "Hello" },
                {
                  role: "assistant",
                  content: "Hi",
                  metadata: { model: "martllm:z-ai/glm-5.3-flash" },
                },
                { role: "system", content: "drop me" },
              ],
            }),
          },
        ],
      })
    }
    return new Response(null, { status: 404 })
  }

  try {
    const cookie = [
      `orlon_session=${token}`,
      `orlon_device=${device}`,
      `csrf_token=${encodeURIComponent(csrf)}`,
    ].join("; ")
    const response = await POST(request(cookie))
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.chats.length, 1)
    assert.equal(body.chats[0].title, "Old chat")
    assert.equal(body.chats[0].messages.length, 2)
    assert.ok(calls.some((url) => url.endsWith("/api/sync/run")))
    assert.ok(calls.some((url) => url.endsWith("/v1/sync")))
  } finally {
    globalThis.fetch = original
  }
})

test("legacy chat import requires a signed-in account", async () => {
  const response = await POST(
    request(`orlon_device=${device}; csrf_token=${encodeURIComponent(csrf)}`)
  )
  assert.equal(response.status, 401)
})
