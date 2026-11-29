import assert from "node:assert/strict"
import { test } from "node:test"
import { extractErrorMessage } from "../app/api/chat/utils.ts"
import { readBody, readBoundedText } from "../lib/orlon/route-utils.ts"
import { getSession } from "../lib/orlon/session.ts"

test("oversized request streams stop before they have been fully read", async () => {
  let pulled = 0
  let cancelled = false
  const body = new ReadableStream({
    pull(controller) {
      pulled++
      if (pulled === 10) controller.close()
      else controller.enqueue(new TextEncoder().encode("1234"))
    },
    cancel() { cancelled = true },
  }, { highWaterMark: 0 })
  const request = new Request("https://orlon.org/api/chat", { method: "POST", body, duplex: "half" })
  assert.equal(await readBoundedText(request, 10), null)
  assert.equal(pulled, 3)
  assert.equal(cancelled, true)
})

test("bounded JSON retains its existing Unicode character limit", async () => {
  const json = JSON.stringify({ title: "é𐐷" })
  const request = new Request("https://orlon.org/api/chat", { method: "POST", body: json })
  assert.deepEqual(await readBody(request, json.length), { title: "é𐐷" })
})

test("a stale account session cannot stay verified through an upstream outage", async (t) => {
  let now = 1_700_000_000_000
  let available = true
  t.mock.method(Date, "now", () => now)
  t.mock.method(globalThis, "fetch", async () => available
    ? Response.json({ user: { username: "sessionfixture", created: 702, plan: "free" } })
    : new Response(null, { status: 503 })
  )
  const request = new Request("https://orlon.org/api/orlon/account", {
    headers: { cookie: `orlon_session=${"a".repeat(40)}` },
  })
  assert.equal((await getSession(request)).state, "signedIn")
  available = false
  assert.equal((await getSession(request, { fresh: true })).state, "signedIn")
  now += 61_000
  assert.equal((await getSession(request)).state, "unsure")
})

test("unknown provider errors never relay internal request detail", () => {
  const privateDetail = "Internal upstream request information"
  assert.doesNotMatch(extractErrorMessage(new Error(privateDetail)), /Internal upstream/)
  assert.match(extractErrorMessage({ statusCode: 429 }), /Rate limit/)
})
