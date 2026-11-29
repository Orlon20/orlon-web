import assert from "node:assert/strict"
import { DatabaseSync } from "node:sqlite"
import { test } from "node:test"

process.env.CSRF_SECRET = "discover-watchlist-test-secret"
const { generateCsrfToken } = await import("../lib/csrf.ts")
const { GET, POST } = await import("../app/api/orlon/discover/watchlists/route.ts")

const url = "https://orlon.org/api/orlon/discover/watchlists"
const token = "a".repeat(40)
const otherToken = "c".repeat(40)
const csrf = generateCsrfToken()
const filters = { q: "grants for filmmakers", category: "grants", location: "remote" }

function request(body, { session = token, csrfToken = csrf } = {}) {
  return new Request(url, {
    method: body ? "POST" : "GET",
    headers: {
      cookie: `orlon_session=${session}; orlon_device=${"b".repeat(32)}; csrf_token=${encodeURIComponent(csrf)}`,
      origin: "https://orlon.org",
      "x-csrf-token": csrfToken,
    },
    body: body && JSON.stringify(body),
  })
}

test("saved searches baseline existing results, deliver new exact matches, and stay account-scoped", async (t) => {
  const sqlite = new DatabaseSync(":memory:")
  const context = Symbol.for("__cloudflare-context__")
  t.after(() => {
    delete globalThis[context]
    sqlite.close()
  })

  let now = Date.parse("2026-01-01T12:00:00Z")
  let revision = new Date(now).toISOString()
  const original = { id: "b000000000000001", title: "Film Fund", organization: "Film Collective" }
  const newMatch = { id: "b000000000000002", title: "Short Film Grant", organization: "Arts Council" }
  let items = [original]
  let softened = false
  let reads = 0
  const prepare = (sql) => ({
    bind: (...values) => ({
      first: async () => sqlite.prepare(sql).get(...values),
      run: async () => ({ success: true, meta: sqlite.prepare(sql).run(...values) }),
    }),
  })
  globalThis[context] = {
    env: {
      DB: { prepare, batch: (statements) => Promise.all(statements.map((s) => s.run())) },
      WEB: {
        fetch: async (input, init) => {
          assert.match(new Headers(init.headers).get("cookie"), new RegExp(token))
          const path = new URL(input).pathname
          if (path === "/api/discover/sources") return Response.json({ updatedAt: revision })
          assert.equal(path, "/api/discover/understand")
          assert.deepEqual(JSON.parse(init.body), { ...filters, page: "1", size: "40", sort: "newest" })
          reads++
          return Response.json({ updatedAt: revision, items, hasMore: false, softened })
        },
      },
    },
  }
  t.mock.method(Date, "now", () => now)
  t.mock.method(globalThis, "fetch", async (input, init) => {
    assert.equal(new URL(input).pathname, "/v1/auth/me")
    const user = new Headers(init.headers).get("authorization") === `Bearer ${token}`
      ? { username: "filmmaker", created: 123 }
      : { username: "visitor", created: 456 }
    return Response.json({ user })
  })
  const post = async (body) => {
    const response = await POST(request(body))
    const result = await response.json()
    assert.equal(response.status, 200, JSON.stringify(result))
    return result
  }
  const nextIndex = () => {
    now += 16 * 60_000
    revision = new Date(now).toISOString()
  }

  assert.equal((await GET(request(undefined, { session: "" }))).status, 401)
  assert.equal((await POST(request({ action: "save", filters }, { csrfToken: "" }))).status, 403)
  assert.equal((await POST(request({ action: "save", filters: {} }))).status, 422)
  const saved = await post({ action: "save", filters })
  const [watchlist] = saved.items
  assert.deepEqual(watchlist.unread, [])
  const repeated = await post({ action: "save", filters: { ...filters, q: " Grants   for FILMMAKERS ", sort: "deadline" } })
  assert.deepEqual(repeated, saved)
  await post({ action: "check" })
  assert.equal(reads, 1, "an unchanged index skips another search")

  nextIndex()
  softened = true
  items = [newMatch]
  assert.deepEqual((await post({ action: "check" })).items[0].unread, [])

  nextIndex()
  softened = false
  items = [newMatch, { ...original, id: "b000000000000003" }]
  const updates = await post({ action: "check" })
  assert.deepEqual(updates.items[0].unread, [newMatch])
  const other = await GET(request(undefined, { session: otherToken }))
  assert.equal(other.headers.get("cache-control"), "no-store")
  assert.deepEqual((await other.json()).items, [])
  const seen = await post({ action: "read", id: watchlist.id, matches: [newMatch.id] })
  assert.deepEqual(seen.items[0].unread, [])

  nextIndex()
  assert.deepEqual((await post({ action: "check" })).items[0].unread, [])
  assert.deepEqual((await post({ action: "remove", id: watchlist.id })).items, [])
})
