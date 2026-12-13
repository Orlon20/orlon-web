import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test } from "node:test"

process.env.CSRF_SECRET = randomBytes(32).toString("hex")
const { generateCsrfToken } = await import("../lib/csrf.ts")
const { POST } = await import("../app/api/orlon/sync/forget/route.ts")
const csrf = generateCsrfToken()

function request(ids, username, token) {
  const cookies = [`csrf_token=${encodeURIComponent(csrf)}`]
  if (token) cookies.push(`orlon_session=${token}`)
  return new Request("http://localhost/api/orlon/sync/forget", {
    method: "POST",
    headers: {
      origin: "http://localhost",
      cookie: cookies.join("; "),
      "x-csrf-token": csrf,
    },
    body: JSON.stringify({ ids, username }),
  })
}

test("a guest acknowledgement cannot complete an expired account's deletion", async () => {
  assert.equal((await POST(request(["chat-1"], "tester"))).status, 401)
  assert.deepEqual(await (await POST(request(["chat-1"], null))).json(), {
    forgotten: 0,
    guest: true,
  })
})

test("oversize batches are rejected rather than partially acknowledged", async () => {
  const ids = Array.from({ length: 601 }, (_, i) => `chat-${i}`)
  assert.equal((await POST(request(ids, null))).status, 422)
  assert.equal((await POST(request(["chat-1", ""], null))).status, 422)
})

test("all sync batches must succeed before the API acknowledges deletion", async (t) => {
  const token = randomBytes(24).toString("hex")
  const ids = Array.from({ length: 61 }, (_, i) => `chat-${i}`)
  let failLast = true
  const batches = []
  t.mock.method(globalThis, "fetch", async (input, init) => {
    if (String(input).endsWith("/v1/auth/me"))
      return Response.json({ user: { username: "tester", plan: "free" } })
    assert.ok(String(input).endsWith("/v1/sync"))
    const { chats } = JSON.parse(init.body)
    assert.ok(chats.every((chat) => chat.deleted === true))
    batches.push(chats.length)
    return Response.json(
      {},
      { status: failLast && chats.length === 1 ? 503 : 200 }
    )
  })
  assert.equal((await POST(request(ids, "different", token))).status, 401)
  assert.equal((await POST(request(ids, "tester", token))).status, 503)
  failLast = false
  const retry = await POST(request([...ids, ids[0]], "tester", token))
  assert.equal(retry.status, 200)
  assert.deepEqual(await retry.json(), { forgotten: 61 })
  assert.deepEqual(batches, [60, 1, 60, 1])
})
