import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import {
  composioUserIdFor,
  isValidConnectedAccountId,
  isValidToolkitSlug,
  redactIntegrationSecrets,
} from "../lib/integrations/composio.ts"
import {
  buildComposioSessionInstructions,
  buildInstalledAppsSummary,
  extractComposioCall,
  isDeferredActionNarration,
  orlonComposioStream,
  wantsComposioTools,
} from "../app/api/chat/composio-stream.ts"
import { canAutoRetry, describeChatError } from "../lib/chat-error.ts"

test("an app session failure gives chat a recovery action and never auto-retries", async (t) => {
  t.mock.method(console, "error", () => {})
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input)
    if (url.pathname === "/v1/auth/me") {
      return Response.json({ user: { username: "app-error-fixture", plan: "free" } })
    }
    assert.equal(url.pathname, "/api/v3/tool_router/session")
    return Response.json({ message: "Private upstream detail" }, { status: 502 })
  })
  const previousKey = Reflect.get(process.env, "COMPOSIO_API_KEY")
  process.env["COMPOSIO_API_KEY"] = "fixture"
  t.after(() => {
    if (previousKey === undefined) delete process.env["COMPOSIO_API_KEY"]
    else Reflect.set(process.env, "COMPOSIO_API_KEY", previousKey)
  })
  const response = await orlonComposioStream({
    request: new Request("https://orlon.org/api/chat", {
      headers: { cookie: `orlon_session=${"c".repeat(40)}` },
    }),
    username: "app-error-fixture",
    model: "orlon/auto",
    messages: [{ role: "user", content: "List my GitHub repositories" }],
    connectedApps: [{ id: "fixture", toolkitSlug: "github", name: "GitHub", logo: null, status: "ACTIVE", enabled: true }],
    explicitAppsChoice: null,
  })
  assert.equal(response.status, 503)
  const payload = await response.json()
  assert.equal(payload.code, "APPS_UNAVAILABLE")
  assert.doesNotMatch(payload.error, /Private upstream/)
  const error = describeChatError({ phase: "reply", code: payload.code, status: response.status })
  assert.equal(error.category, "apps")
  assert.equal(error.action, "manage_apps")
  assert.equal(error.retry, "reply")
  assert.equal(canAutoRetry(error), false)
})

test("composioUserIdFor generates deterministic normalized external user ids", () => {
  assert.equal(composioUserIdFor("Alice_Dev"), "orlon_alice_dev")
  assert.equal(composioUserIdFor("john.doe@example.com"), "orlon_john.doe_example.com")
  assert.notEqual(composioUserIdFor("alice"), composioUserIdFor("bob"))
})

test("toolkit slug and connected account id validators reject unsafe values", () => {
  assert.equal(isValidToolkitSlug("gmail"), true)
  assert.equal(isValidToolkitSlug("google_calendar"), true)
  assert.equal(isValidToolkitSlug("google-drive"), true)
  assert.equal(isValidToolkitSlug("../etc/passwd"), false)
  assert.equal(isValidToolkitSlug("Gmail"), false)
  assert.equal(isValidToolkitSlug(""), false)

  assert.equal(isValidConnectedAccountId("ca_WBOJh4a74t91"), true)
  assert.equal(isValidConnectedAccountId("ca_123-abc"), true)
  assert.equal(isValidConnectedAccountId("bad/id"), false)
  assert.equal(isValidConnectedAccountId("id with spaces"), false)
  assert.equal(isValidConnectedAccountId(""), false)
})

test("redactIntegrationSecrets scrubs API keys and bearer tokens", () => {
  const input =
    'x-api-key: ak_NzbkXmj1BM4zr4MieBaw Authorization: Bearer secret_token_123456'
  const cleaned = redactIntegrationSecrets(input)
  assert.doesNotMatch(cleaned, /ak_NzbkXmj1BM4zr4MieBaw/)
  assert.doesNotMatch(cleaned, /secret_token_123456/)
  assert.match(cleaned, /\[redacted\]/)
})

test("wantsComposioTools enables only installed and enabled apps", () => {
  const enabledApps = [
    {
      id: "ca_1",
      toolkitSlug: "gmail",
      name: "Gmail",
      logo: null,
      status: "ACTIVE",
      enabled: true,
    },
  ]
  const pausedApps = [
    {
      ...enabledApps[0],
      enabled: false,
    },
  ]

  assert.equal(wantsComposioTools("What is binary search?", enabledApps, null), false)
  assert.equal(wantsComposioTools("What is binary search?", [], true), false)
  assert.equal(wantsComposioTools("What apps do I have installed?", pausedApps, true), false)
  assert.equal(wantsComposioTools("What apps do I have installed?", enabledApps, null), true)
  assert.equal(wantsComposioTools("Summarize my unread Gmail messages", enabledApps, null), true)
  assert.equal(wantsComposioTools("Open my Gmail inbox", enabledApps, false), false)

  // Follow-up in an active app conversation ("can u delete them all" after "can u check my emails")
  const history = [
    { role: "user", content: "can u check my emails" },
    { role: "assistant", content: "What would you like me to check in your inbox?" },
  ]
  assert.equal(wantsComposioTools("can u delete them all", enabledApps, null, history), true)
})

test("buildInstalledAppsSummary tells the AI which installed apps are enabled or paused", () => {
  assert.equal(buildInstalledAppsSummary([]), "")
  const summary = buildInstalledAppsSummary([
    {
      id: "ca_1",
      toolkitSlug: "gmail",
      name: "Gmail",
      logo: null,
      status: "ACTIVE",
      enabled: true,
    },
    {
      id: "ca_2",
      toolkitSlug: "github",
      name: "GitHub",
      logo: null,
      status: "ACTIVE",
      enabled: false,
    },
  ])
  assert.match(summary, /Gmail \(gmail\)/)
  assert.match(summary, /Paused apps.*GitHub \(github\)/)
})

test("buildComposioSessionInstructions scopes tools strictly to installed & enabled apps", () => {
  const prompt = buildComposioSessionInstructions(
    [
      {
        id: "ca_1",
        toolkitSlug: "gmail",
        name: "Gmail",
        logo: null,
        status: "ACTIVE",
        enabled: true,
      },
      {
        id: "ca_2",
        toolkitSlug: "github",
        name: "GitHub",
        logo: null,
        status: "ACTIVE",
        enabled: false,
      },
    ],
    null
  )
  assert.match(prompt, /COMPOSIO_SEARCH_TOOLS/)
  assert.match(prompt, /COMPOSIO_MULTI_EXECUTE_TOOL/)
  assert.doesNotMatch(prompt, /COMPOSIO_MANAGE_CONNECTIONS/)
  assert.match(prompt, /gmail/)
  assert.match(prompt, /Paused|paused/)
})

test("extractComposioCall parses tool calls with nested JSON and rejects prose", () => {
  const direct = extractComposioCall(
    '[COMPOSIO_CALL: {"tool":"COMPOSIO_MULTI_EXECUTE_TOOL","arguments":{"tools":[{"tool_slug":"GMAIL_FETCH_EMAILS","arguments":{"max_results":5}}]}}]'
  )
  assert.ok(direct)
  assert.equal(direct.tool, "COMPOSIO_MULTI_EXECUTE_TOOL")
  assert.equal(Array.isArray(direct.arguments.tools), true)

  const fenced = extractComposioCall(
    '```text\n[COMPOSIO_CALL: {"tool":"COMPOSIO_SEARCH_TOOLS","arguments":{"query":"gmail"}}]\n```'
  )
  assert.ok(fenced)
  assert.equal(fenced.tool, "COMPOSIO_SEARCH_TOOLS")

  const withPreamble = extractComposioCall(
    'Let me check your inbox.\n[COMPOSIO_CALL: {"tool":"COMPOSIO_MULTI_EXECUTE_TOOL","arguments":{"tools":[{"tool_slug":"GMAIL_FETCH_EMAILS","arguments":{"max_results":10}}]}}]'
  )
  assert.ok(withPreamble)
  assert.equal(withPreamble.tool, "COMPOSIO_MULTI_EXECUTE_TOOL")

  assert.equal(
    extractComposioCall("Here is the summary of your emails: everything looks good."),
    null
  )
  assert.equal(extractComposioCall('[COMPOSIO_CALL: {"tool": invalid}]'), null)

  const longPreamble = `${"a".repeat(450)}\n[COMPOSIO_CALL: {"tool":"COMPOSIO_MULTI_EXECUTE_TOOL","arguments":{"tools":[{"tool_slug":"GMAIL_MOVE_TO_TRASH","arguments":{"message_id":"123"}}]}}]`
  assert.equal(extractComposioCall(longPreamble)?.tool, "COMPOSIO_MULTI_EXECUTE_TOOL")

  assert.equal(isDeferredActionNarration("I'm moving those messages to Trash now."), true)
  assert.equal(
    isDeferredActionNarration("I haven't moved them yet. I'll first retrieve the unread message IDs, then move those messages to Trash."),
    true
  )
  assert.equal(isDeferredActionNarration("Moved all 8 unread emails to Trash."), false)
})

test("Apps UI lives cleanly in its own /apps tab, Sidebar, and Plus menu without clutter", () => {
  const plusMenu = readFileSync(
    new URL("../app/components/chat-input/button-plus-menu.tsx", import.meta.url),
    "utf8"
  )
  const sidebar = readFileSync(
    new URL("../app/components/layout/sidebar/app-sidebar.tsx", import.meta.url),
    "utf8"
  )
  const settingsContent = readFileSync(
    new URL("../app/components/layout/settings/settings-content.tsx", import.meta.url),
    "utf8"
  )
  const appsView = readFileSync(
    new URL("../app/(app)/apps/apps-view.tsx", import.meta.url),
    "utf8"
  )
  const chatInput = readFileSync(
    new URL("../app/components/chat-input/chat-input.tsx", import.meta.url),
    "utf8"
  )
  const assistantMsg = readFileSync(
    new URL("../app/components/chat/message-assistant.tsx", import.meta.url),
    "utf8"
  )
  assert.match(plusMenu, /Installed apps|Apps/)
  // Apps sits in the sidebar's More menu, rendered from MORE_NAV.
  const nav = readFileSync(
    new URL("../app/components/layout/sidebar/create-nav.ts", import.meta.url),
    "utf8"
  )
  assert.match(sidebar, /<NavMore/)
  assert.match(nav, /MORE_NAV[\s\S]*href: "\/apps"/)
  assert.doesNotMatch(settingsContent, /id:\s*"apps"/)
  assert.doesNotMatch(appsView, /Composio Sessions/)
  assert.doesNotMatch(chatInput, /ButtonApps/)
  assert.doesNotMatch(assistantMsg, /preferences\.showToolInvocations \|\|/)
})

test("Composio integration uses native fetch without heavy SDK or committed keys", () => {
  const composioTs = readFileSync(
    new URL("../lib/integrations/composio.ts", import.meta.url),
    "utf8"
  )
  const composioStreamTs = readFileSync(
    new URL("../app/api/chat/composio-stream.ts", import.meta.url),
    "utf8"
  )
  const pkgJson = readFileSync(
    new URL("../package.json", import.meta.url),
    "utf8"
  )
  assert.doesNotMatch(pkgJson, /@composio\/core/)
  assert.doesNotMatch(composioTs, /ak_[A-Za-z0-9]{12,}/)
  assert.match(composioStreamTs, /ORLON_ANNOTATION\.turn/)
  assert.match(composioStreamTs, /safeUpstreamMessage/)
})
