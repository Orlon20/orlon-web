import assert from "node:assert/strict"
import { test } from "node:test"

const { normalizeLegacyChange, normalizeLegacyChanges, legacyFromOldSite } =
  await import("../lib/orlon/legacy-chats.ts")

const change = (data, extra = {}) => ({
  id: data.id,
  updated: Date.parse("2026-11-20T12:00:00.000Z"),
  data: JSON.stringify(data),
  ...extra,
})

test("imports an old account chat and links it to its Orlon conversation", () => {
  const chat = normalizeLegacyChange(
    change({
      id: "conv-123",
      title: "Old planning chat",
      project: { id: "project-1", name: "School", instructions: "Be brief" },
      created_at: "2026-11-19T10:00:00.000Z",
      messages: [
        {
          role: "USER",
          content: "Plan my week",
          timestamp: "2026-11-19T10:00:00.000Z",
        },
        {
          role: "ASSISTANT",
          content: "Start with Monday.",
          timestamp: "2026-11-19T10:00:03.000Z",
          metadata: { model: "anthropic/claude", web_search: true },
        },
        { role: "SYSTEM_EVENT", content: "not a turn" },
      ],
    })
  )

  assert.equal(chat.id, "conv-123")
  assert.equal(chat.title, "Old planning chat")
  assert.equal(chat.model, "anthropic/claude")
  assert.deepEqual(chat.project, {
    id: "project-1",
    name: "School",
    instructions: "Be brief",
  })
  assert.equal(chat.messages.length, 2)
  assert.deepEqual(
    chat.messages.map((message) => message.role),
    ["user", "assistant"]
  )
  assert.equal(chat.messages[1].annotations[0].type, "orlon-turn")
  assert.equal(chat.messages[1].annotations[0].conversationId, "conv-123")
  assert.equal(chat.messages[1].annotations[0].searched, true)
})

test("drops deleted, AGI and empty chats", () => {
  assert.equal(
    normalizeLegacyChange(
      change({ id: "conv-1", messages: [] }, { deleted: true })
    ),
    null
  )
  assert.equal(
    normalizeLegacyChange(
      change({
        id: "conv-2",
        _orlon_workspace: "agi",
        messages: [{ role: "USER", content: "Hi" }],
      })
    ),
    null
  )
  assert.equal(
    normalizeLegacyChange(
      change({
        id: "conv-3",
        messages: [{ role: "SYSTEM_EVENT", content: "x" }],
      })
    ),
    null
  )
})

test("keeps the newest copy when a chat arrives twice", () => {
  const older = change({
    id: "conv-4",
    title: "Older",
    messages: [{ role: "USER", content: "Hi" }],
  })
  const newer = {
    ...change({
      id: "conv-4",
      title: "Newer",
      messages: [
        { role: "USER", content: "Hi" },
        { role: "ASSISTANT", content: "Hello" },
      ],
    }),
    updated: Date.parse("2026-11-21T12:00:00.000Z"),
  }
  const chats = normalizeLegacyChanges([older, newer])
  assert.equal(chats.length, 1)
  assert.equal(chats[0].title, "Newer")
  assert.equal(chats[0].messages.length, 2)
})

test("falls back to the old website's conversation and message shapes", () => {
  const chat = legacyFromOldSite(
    {
      id: "conv-5",
      title: "Old site chat",
      created_at: "2026-11-18T09:00:00.000Z",
      updated_at: "2026-11-18T09:01:00.000Z",
      pinned: true,
    },
    [
      {
        id: "m1",
        role: "USER",
        content: "Hello",
        timestamp: "2026-11-18T09:00:00.000Z",
      },
      {
        id: "m2",
        role: "ASSISTANT",
        content: "Hi there",
        timestamp: "2026-11-18T09:01:00.000Z",
      },
    ]
  )
  assert.equal(chat.id, "conv-5")
  assert.equal(chat.pinned, true)
  assert.equal(chat.messages.length, 2)
})

test("a long reply and its sources survive a restore on another device", async () => {
  const { orlonTurnOf } = await import("../lib/orlon/chat-annotations.ts")
  const long = "Paragraph. ".repeat(9_000).trim() // ~99k characters
  const chat = normalizeLegacyChange(
    change({
      id: "conv-long",
      messages: [
        { role: "USER", content: "Write the full report", timestamp: "2026-11-19T10:00:00.000Z" },
        {
          role: "ASSISTANT",
          content: long,
          timestamp: "2026-11-19T10:00:09.000Z",
          metadata: {
            web_search: true,
            sources: [
              { url: "https://example.com/a", title: "A" },
              { url: "javascript:alert(1)", title: "bad" },
            ],
          },
        },
      ],
    })
  )
  const reply = chat.messages[1]
  assert.equal(reply.content.length, long.length, "restored reply must not be cut")
  const turn = orlonTurnOf(reply.annotations)
  assert.deepEqual(turn.sources.map((s) => s.url), ["https://example.com/a"])
})
