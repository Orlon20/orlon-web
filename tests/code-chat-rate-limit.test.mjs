import assert from "node:assert/strict"
import { test } from "node:test"
import { POST } from "../app/api/orlon/code-chat/[[...path]]/route.ts"

test("a throttled Code gateway request gets a retry delay before model routing", async (t) => {
  const contextKey = Symbol.for("__cloudflare-context__")
  const previousContext = globalThis[contextKey]
  const keys = []
  globalThis[contextKey] = {
    env: {
      RATE_API: {
        async limit({ key }) {
          keys.push(key)
          return { success: false }
        },
      },
    },
  }
  t.after(() => {
    if (previousContext === undefined) delete globalThis[contextKey]
    else globalThis[contextKey] = previousContext
  })
  const fetch = t.mock.method(globalThis, "fetch", async (input) => {
    assert.equal(new URL(input).pathname, "/v1/auth/me")
    return Response.json({ user: { username: "TestAccount", verified: true, plan: "pro" } })
  })

  const response = await POST(
    new Request("https://orlon.local/api/orlon/code-chat/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer fixture-code-gateway-session",
        "CF-Connecting-IP": "192.0.2.7",
      },
      body: "body must not be parsed when throttled",
    }),
    { params: Promise.resolve({ path: ["chat", "completions"] }) }
  )

  assert.equal(response.status, 429)
  assert.equal(response.headers.get("Retry-After"), "60")
  assert.equal(response.headers.get("Cache-Control"), "no-store")
  assert.equal((await response.json()).error.code, "rate_limited")
  assert.deepEqual(keys, ["code-chat:testaccount:192.0.2.7"])
  assert.equal(fetch.mock.callCount(), 1)
})
