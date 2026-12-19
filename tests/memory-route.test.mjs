import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"

process.env.CSRF_SECRET = "memory-route-test-secret"
const { generateCsrfToken } = await import("../lib/csrf.ts")
const { GET, PATCH, DELETE } = await import("../app/api/orlon/memories/route.ts")
const { GET: getProfile } = await import("../app/api/orlon/profile/route.ts")
const { readDirectMemories } = await import("../lib/orlon/memory-server.ts")
const { buildSystemPrompt } = await import("../lib/prompt/build.ts")

const token = "a".repeat(40)
const otherToken = "c".repeat(40)
const device = "b".repeat(32)
const csrf = generateCsrfToken()
const id = "a0000000-0000-4000-a000-000000000000"
const example = { id, project_id: null, text: "The person prefers metric units." }

function request(method = "GET", options = {}) {
  const headers = new Headers({
    cookie: [
      options.guest ? "" : `orlon_session=${options.token ?? token}`,
      `orlon_device=${device}`,
      `csrf_token=${encodeURIComponent(csrf)}`,
    ].filter(Boolean).join("; "),
    origin: options.origin ?? "https://orlon.org",
  })
  if (!options.noCsrf) headers.set("x-csrf-token", csrf)
  const url = new URL("https://orlon.org/api/orlon/memories")
  if (options.id) url.searchParams.set("id", options.id)
  return new Request(url, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
}

test("memory controls preserve account identity and keep responses private", async (t) => {
  const calls = []
  const state = { enabled: true, history_enabled: true, items: [example] }
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const path = new URL(input).pathname
    const cookie = new Headers(init.headers).get("cookie")
    assert.ok(cookie.includes(`orlon_device=${device}`))
    calls.push([path, init.method, JSON.parse(init.body ?? "null")])
    if (cookie.includes(otherToken)) return Response.json({ ...state, items: [] })
    assert.ok(cookie.includes(`orlon_session=${token}`))
    if (init.method === "PATCH") Object.assign(state, JSON.parse(init.body))
    if (init.method === "DELETE") state.items = []
    return Response.json(state)
  })

  assert.equal((await GET(request("GET", { guest: true }))).status, 401)
  assert.equal((await PATCH(request("PATCH", { noCsrf: true, body: { enabled: false } }))).status, 403)
  assert.equal((await DELETE(request("DELETE", { origin: "https://other.example" }))).status, 403)
  assert.equal((await PATCH(request("PATCH", { body: { enabled: "off" } }))).status, 422)
  assert.equal((await DELETE(request("DELETE", { id: "not-an-id" }))).status, 422)
  assert.equal(calls.length, 0)

  const first = await GET(request())
  assert.equal(first.headers.get("cache-control"), "no-store")
  assert.deepEqual((await first.json()).items, [example])
  const other = await GET(request("GET", { token: otherToken }))
  assert.deepEqual((await other.json()).items, [])
  const paused = await PATCH(request("PATCH", { body: { enabled: false, uid: "ignored" } }))
  assert.equal((await paused.json()).enabled, false)
  assert.equal((await DELETE(request("DELETE", { id }))).status, 200)
  assert.equal((await DELETE(request("DELETE"))).status, 200)
  assert.deepEqual(calls.slice(-3), [
    ["/api/memories", "PATCH", { enabled: false }],
    [`/api/memories/${id}`, "DELETE", null],
    ["/api/memories", "DELETE", null],
  ])
})

test("memory writes report upstream failure instead of pretending success", async (t) => {
  const failToken = "d".repeat(40)
  t.mock.method(globalThis, "fetch", async (input) => {
    const path = new URL(input).pathname
    if (path === "/v1/auth/me") {
      return Response.json({
        user: { username: "memfail", plan: "free", planKnown: true },
      })
    }
    return Response.json({ error: "store down" }, { status: 503 })
  })

  const read = await GET(request("GET", { token: failToken }))
  assert.equal(read.status, 200)
  assert.equal((await read.json()).localOnly, true)

  const patch = await PATCH(
    request("PATCH", { token: failToken, body: { enabled: false } })
  )
  assert.equal(patch.status, 503)
  const removeOne = await DELETE(request("DELETE", { token: failToken, id }))
  assert.equal(removeOne.status, 503)
  const removeAll = await DELETE(request("DELETE", { token: failToken }))
  assert.equal(removeAll.status, 503)
})

test("adaptive profile distinguishes an older worker from a temporary outage", async (t) => {
  let status = 404
  t.mock.method(globalThis, "fetch", async (input) => {
    assert.equal(new URL(input).pathname, "/api/profile")
    return Response.json({}, { status })
  })

  assert.equal((await getProfile(request("GET", { guest: true }))).status, 401)
  const unsupported = await getProfile(request())
  assert.equal(unsupported.status, 501)
  assert.equal(unsupported.headers.get("cache-control"), "no-store")

  status = 502
  assert.equal((await getProfile(request())).status, 503)
})

test("direct chat uses bounded account-wide context only while memory is enabled", async (t) => {
  const state = {
    enabled: true,
    history_enabled: false,
    items: [
      ...Array.from({ length: 8 }, (_, i) => ({ ...example, text: `Ordinary memory ${i} ${"x".repeat(200)}` })),
      example,
      { ...example, project_id: "project-1", text: "Project-only metric units." },
    ],
  }
  t.mock.method(globalThis, "fetch", async () => Response.json(state))
  const memories = await readDirectMemories(request(), token, "Can you use metric units?")
  assert.equal(memories[0], example.text)
  // The budget is a maximum, not a target. Notes with no overlap, no shared
  // concept and no style role are left out rather than padding the prompt.
  assert.deepEqual(memories, [example.text])
  assert.ok(memories.every((note) => note.length <= 140 && !note.includes("Project-only")))
  const prompt = buildSystemPrompt({ messages: [], memories })
  assert.match(prompt.turn, /reference data/)
  assert.match(prompt.turn, /prefers metric units/)
  assert.doesNotMatch(prompt.standing, /prefers metric units/)
  state.enabled = false
  assert.deepEqual(await readDirectMemories(request(), token, "metric units"), [])
})

test("About you reads and edits the signed-in profile without caching it", async (t) => {
  const about = await import("../app/api/orlon/about/route.ts")
  const calls = []
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const headers = new Headers(init.headers)
    assert.ok(headers.get("cookie").includes(`orlon_session=${token}`))
    calls.push([new URL(input).pathname, init.method, JSON.parse(init.body || "null")])
    return Response.json({ sections: [] })
  })
  assert.equal((await about.GET(request("GET", { guest: true }))).status, 401)
  assert.equal((await about.POST(request("POST", { noCsrf: true }))).status, 403)
  assert.equal((await about.POST(request("POST", { body: { text: "hi" } }))).status, 422)
  assert.equal((await about.DELETE(request("DELETE", { id: "unknown" }))).status, 422)
  assert.deepEqual(calls, [])
  const profile = await about.GET(request())
  assert.equal(profile.headers.get("cache-control"), "no-store")
  assert.deepEqual(await profile.json(), { sections: [] })
  assert.equal((await about.POST(request("POST", { body: { text: " I like hiking " } }))).status, 200)
  assert.equal((await about.DELETE(request("DELETE", { id: "interests:abc123" }))).status, 200)
  assert.equal((await about.DELETE(request("DELETE"))).status, 200)
  assert.deepEqual(calls, [
    ["/api/about", "GET", null],
    ["/api/about/lines", "POST", { text: "I like hiking" }],
    ["/api/about/lines/interests%3Aabc123", "DELETE", null],
    ["/api/about", "DELETE", null],
  ])
})

test("About you keeps an upstream validation error even when its body is not JSON", async (t) => {
  const about = await import("../app/api/orlon/about/route.ts")
  t.mock.method(globalThis, "fetch", async () => new Response("bad request", { status: 422 }))
  const response = await about.POST(
    request("POST", { body: { text: "I like hiking" } })
  )
  assert.equal(response.status, 422)
  assert.match((await response.json()).error, /couldn't save/i)
})

test("About you tells an older worker apart from an outage, and the panel has an empty state", async (t) => {
  const about = await import("../app/api/orlon/about/route.ts")
  t.mock.method(globalThis, "fetch", async () => new Response("Not found", { status: 404 }))
  const response = await about.GET(request())
  assert.equal(response.status, 501)
  const panel = readFileSync(new URL("../app/components/layout/settings/account/about-you-settings.tsx", import.meta.url), "utf8")
  assert.match(panel, /Orlon learns useful details as you chat\. Add anything you’d like it to remember\./)
  assert.match(panel, /Memory is paused\. You can still review and remove details here\./)
  assert.match(panel, /<AlertDialog>/)
  assert.doesNotMatch(panel, /\bconfirm\(/)
  const adaptive = readFileSync(new URL("../app/components/layout/settings/account/adaptive-profile-settings.tsx", import.meta.url), "utf8")
  assert.doesNotMatch(adaptive, /location and logins are excluded/)
})
