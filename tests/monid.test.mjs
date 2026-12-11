import assert from "node:assert/strict"
import { test } from "node:test"
import { POST } from "../app/api/orlon/code-monid/route.ts"
import { handleCodeMonid } from "../lib/integrations/code-monid.ts"
import {
  MonidError,
  coinsMentioned,
  detectSocialIntent,
  monidPrices,
  monidSocialSearch,
  platformOfUrl,
  planMonidTurn,
  redactMonidSecrets,
  runMonidFree,
  socialSourcesOf,
} from "../lib/integrations/monid.ts"
import { classifyIntent } from "../lib/orlon/intent.ts"

process.env.MONID_API_KEY = "monid_test_0123456789abcdef"

/** Answers as Monid, recording what it was asked. */
function monid(t) {
  const calls = []
  const original = globalThis.fetch
  globalThis.fetch = async (url, init = {}) => {
    const { pathname } = new URL(url)
    const body = init.body ? JSON.parse(init.body) : undefined
    calls.push({ method: init.method ?? "GET", path: pathname, body })
    if (pathname === "/v1/run") {
      assert.equal(body.maxCost, 0, "every run must pin maxCost: 0")
      return Response.json({
        runId: "run_1",
        status: "COMPLETED",
        output: {
          posts: [
            {
              id: "p1",
              url: "https://www.reddit.com/r/test/comments/p1/hello/",
              author: { handle: "ana" },
              title: "Hello world",
              text: "A post about hello world.",
              likes: 42,
              comments: 3,
            },
          ],
          results: [
            {
              title: "Example",
              url: "https://example.com/a",
              site_name: "Example",
              snippet: "An example page.",
            },
          ],
          coins: { "coingecko:bitcoin": { price: 67000 } },
        },
        billing: { reportedCost: { value: 0 } },
      })
    }
    return Response.json({}, { status: 404 })
  }
  t.after(() => {
    globalThis.fetch = original
  })
  return calls
}

test("only allowlisted free endpoints run, and maxCost is pinned to 0", async (t) => {
  const calls = monid(t)
  await assert.rejects(
    () => runMonidFree("sft", "/free/reddit/hot-sort", { body: {} }),
    { status: 400 }
  )
  assert.equal(calls.length, 0, "nothing reached Monid")

  const output = await runMonidFree("sft", "/free/reddit/search", {
    body: { query: "hello" },
  })
  assert.equal(calls.at(-1).path, "/v1/run")
  assert.equal(calls.at(-1).body.provider, "sft")
  assert.equal(calls.at(-1).body.endpoint, "/free/reddit/search")
  assert.equal(calls.at(-1).body.maxCost, 0)
  assert.ok(Array.isArray(output.posts))
})

test("a 429 free-quota refusal surfaces as MonidError 429", async (t) => {
  const original = globalThis.fetch
  globalThis.fetch = async () =>
    Response.json(
      { code: "FREE_LOOKUPS_USED", message: "free limit used" },
      { status: 429 }
    )
  t.after(() => {
    globalThis.fetch = original
  })
  await assert.rejects(
    () => runMonidFree("tinyfish", "/free/search", { queryParams: { query: "x" } }),
    (error) => error instanceof MonidError && error.status === 429
  )
})

test("secrets are redacted", () => {
  assert.equal(
    redactMonidSecrets("key monid_live_zgdHQdAOIhEKfWG9YXSbIQX6 here"),
    "key [redacted] here"
  )
  assert.match(redactMonidSecrets("Bearer abcdefgh12345678"), /Bearer \[redacted\]/)
})

test("social search maps items to sources and drops non-https URLs", async (t) => {
  monid(t)
  const found = await monidSocialSearch("reddit", "hello world today")
  assert.equal(found.platform, "reddit")
  assert.equal(found.items.length, 1)
  assert.equal(found.sources.length, 1)
  assert.equal(found.sources[0].type, "social")
  assert.match(found.context, /Hello world/)

  const sources = socialSourcesOf(
    [
      { url: "http://example.com/insecure", title: "No" },
      { url: "https://example.com/ok", title: "Yes", text: "ok text" },
    ],
    "Web"
  )
  assert.equal(sources.length, 1)
  assert.equal(sources[0].url, "https://example.com/ok")
})

test("prices normalize coin names and reject bad input", async (t) => {
  const calls = monid(t)
  await monidPrices(["Bitcoin", "ETH!!", "solana"])
  assert.equal(calls.at(-1).body.provider, "defillama")
  assert.match(calls.at(-1).body.input.pathParams.coins, /coingecko:bitcoin/)
  assert.match(calls.at(-1).body.input.pathParams.coins, /coingecko:solana/)
  await assert.rejects(() => monidPrices(["!!!"]), { status: 400 })
})

test("social intent detection is conservative", () => {
  assert.equal(detectSocialIntent("look at this video https://www.youtube.com/watch?v=abc and tell me the comments"), "youtube")
  assert.equal(detectSocialIntent("what are people saying on reddit about the new phone"), "reddit")
  assert.equal(detectSocialIntent("check tiktok for dance trends"), "tiktok")
  assert.equal(detectSocialIntent("I saw a post on Instagram yesterday"), undefined)
  assert.equal(detectSocialIntent("what is bitcoin price"), undefined)
  assert.equal(platformOfUrl("https://twitter.com/ana/status/1"), "x")
  assert.equal(platformOfUrl("https://example.com/x"), undefined)
  assert.equal(platformOfUrl("javascript:alert(1)"), undefined)
})

test("coin detection and turn planning cap the lookups", () => {
  assert.deepEqual(coinsMentioned("what is the price of bitcoin and eth?"), ["bitcoin", "ethereum"])
  const plan = planMonidTurn("look at this video https://www.youtube.com/watch?v=abc and tell me the comments")
  assert.ok(plan)
  assert.equal(plan.platform, "youtube")
  assert.equal(plan.ref, "https://www.youtube.com/watch?v=abc")
  assert.equal(plan.wantsComments, true)
  assert.equal(planMonidTurn("hello there, how are you?"), null)
})

test("chat intent flags social turns", () => {
  const intent = classifyIntent("what are people saying on reddit about AI tools?", {})
  assert.equal(intent.tools.social, true)
  const plain = classifyIntent("explain recursion simply", {})
  assert.equal(plain.tools.social, false)
})

test("the Code proxy runs only allowlisted tools", async (t) => {
  const calls = monid(t)
  const result = await handleCodeMonid({
    tool: "MONID_SOCIAL_SEARCH",
    arguments: { platform: "reddit", query: "hello world today" },
  })
  assert.equal(result.platform, "reddit")
  assert.equal(calls.at(-1).body.maxCost, 0)
  await assert.rejects(
    () => handleCodeMonid({ tool: "MONID_UNKNOWN", arguments: {} }),
    { status: 404 }
  )
  await assert.rejects(
    () => handleCodeMonid({ tool: "MONID_SOCIAL_SEARCH", arguments: { platform: "myspace", query: "x" } }),
    { status: 400 }
  )
})

test("the Code route needs an Orlon token, not a browser cookie", async () => {
  const response = await POST(
    new Request("https://orlon.org/api/orlon/code-monid", {
      method: "POST",
      headers: { cookie: "orlon_session=abc" },
      body: JSON.stringify({ tool: "MONID_PRICES", arguments: { coins: ["bitcoin"] } }),
    })
  )
  assert.equal(response.status, 401)
})
