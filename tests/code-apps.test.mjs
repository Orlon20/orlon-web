import assert from "node:assert/strict"
import { test } from "node:test"
import { POST } from "../app/api/orlon/code-apps/[...path]/route.ts"
import { handleCodeApps } from "../lib/integrations/code-apps.ts"

process.env.COMPOSIO_API_KEY = "ak_test"

/** Answers as Composio, recording what it was asked. */
function composio(t) {
  const calls = []
  const original = globalThis.fetch
  globalThis.fetch = async (url, init = {}) => {
    const { pathname, search } = new URL(url)
    const path = pathname.replace("/api/v3", "")
    calls.push({
      method: init.method ?? "GET",
      path: path + search,
      body: init.body ? JSON.parse(init.body) : undefined,
    })
    if (path === "/tool_router/session")
      return Response.json({ session_id: "trs_1" })
    if (path === "/connected_accounts/ca_ana")
      return Response.json({ user_id: "orlon_ana", secret: "oauth" })
    return Response.json({ items: [] })
  }
  t.after(() => {
    globalThis.fetch = original
  })
  return calls
}

const call = (user, method, path, body, query = "") =>
  handleCodeApps(user, {
    method,
    path: path.split("/"),
    query: new URLSearchParams(query),
    body: body ?? null,
  })

test("apps always act as the signed-in person", async (t) => {
  const calls = composio(t)
  await call("Ana", "POST", "tool_router/session", { user_id: "orlon_bob" })
  assert.equal(calls.at(-1).body.user_id, "orlon_ana")

  await call("Ana", "GET", "connected_accounts", null, "user_ids=orlon_bob")
  assert.equal(
    calls.at(-1).path,
    "/connected_accounts?user_ids=orlon_ana&limit=50"
  )
})

test("a session only works for the person it was made for", async (t) => {
  const calls = composio(t)
  const { session_id } = await call("ana", "POST", "tool_router/session", {})
  const execute = (user, session, tool_slug = "COMPOSIO_SEARCH_TOOLS") =>
    call(user, "POST", `tool_router/session/${session}/execute`, {
      tool_slug,
      arguments: {},
    })

  await execute("ana", session_id)
  assert.equal(calls.at(-1).path, "/tool_router/session/trs_1/execute")

  const before = calls.length
  for (const attempt of [
    () => execute("bob", session_id),
    () => execute("ana", "trs_1"),
    () => execute("ana", "trs_1.00"),
    () => execute("ana", `trs_2.${session_id.split(".")[1]}`),
  ])
    await assert.rejects(attempt, { status: 404 })
  // Composio's paid sandboxes are not part of Orlon Code.
  await assert.rejects(
    () => execute("ana", session_id, "COMPOSIO_REMOTE_BASH_TOOL"),
    {
      status: 400,
    }
  )
  assert.equal(calls.length, before, "nothing reached Composio")
})

test("a connection can only be read or removed by its owner", async (t) => {
  const calls = composio(t)
  for (const method of ["GET", "DELETE"])
    await assert.rejects(
      () => call("bob", method, "connected_accounts/ca_ana"),
      { status: 404 }
    )
  assert.ok(calls.every((entry) => entry.method === "GET"))

  assert.deepEqual(await call("ana", "GET", "connected_accounts/ca_ana"), {
    id: "ca_ana",
    user_id: "orlon_ana",
  })
  await call("ana", "DELETE", "connected_accounts/ca_ana")
  assert.equal(calls.at(-1).method, "DELETE")
})

test("connecting returns to Orlon, and other Composio paths stay closed", async (t) => {
  const calls = composio(t)
  const { session_id } = await call("ana", "POST", "tool_router/session", {})
  await call("ana", "POST", `tool_router/session/${session_id}/link`, {
    toolkit: "gmail",
    callback_url: "https://evil.example/",
  })
  assert.equal(
    calls.at(-1).body.callback_url,
    "https://orlon.org/integrations/callback?toolkit=gmail"
  )
  const before = calls.length
  for (const [method, path] of [
    ["GET", "api_keys"],
    ["POST", "auth_configs"],
    ["GET", "connected_accounts/../api_keys"],
    ["GET", `tool_router/session/${session_id}/files`],
  ])
    await assert.rejects(() => call("ana", method, path))
  assert.equal(calls.length, before)
})

test("the route needs an Orlon token, not a browser cookie", async () => {
  const response = await POST(
    new Request("https://orlon.org/api/orlon/code-apps/tool_router/session", {
      method: "POST",
      headers: { cookie: "orlon_session=abc" },
      body: "{}",
    }),
    { params: Promise.resolve({ path: ["tool_router", "session"] }) }
  )
  assert.equal(response.status, 401)
})
