import assert from "node:assert/strict"
import { test } from "node:test"
import { indexedDB } from "fake-indexeddb"

test("local pin and model updates persist without overwriting each other", async (t) => {
  t.mock.method(globalThis, "fetch", () => assert.fail("Local edits must not call the server"))
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  delete process.env.NEXT_PUBLIC_SUPABASE_URL
  globalThis.window = {}
  globalThis.indexedDB = indexedDB
  t.after(() => {
    if (supabaseUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = supabaseUrl
    delete globalThis.window
    delete globalThis.indexedDB
  })

  const { updateChatModel, toggleChatPin } = await import("../lib/chat-store/chats/api.ts")
  const { deleteFromIndexedDB, readFromIndexedDB, writeToIndexedDBStrict } =
    await import("../lib/chat-store/persist.ts")

  const chat = { id: "one", title: "One", model: "martllm:z-ai/glm-5.3-flash", pinned: false, project_id: "project" }
  const other = { id: "two", title: "Two", pinned: false }
  await writeToIndexedDBStrict("chats", [chat, other])
  await Promise.all([updateChatModel(chat.id, "orlon/other"), toggleChatPin(chat.id, true)])
  const pinned = await readFromIndexedDB("chats", chat.id)
  assert.ok(pinned.pinned_at)
  assert.deepEqual(pinned, { ...chat, model: "orlon/other", pinned: true, pinned_at: pinned.pinned_at })
  assert.deepEqual(await readFromIndexedDB("chats", other.id), other)

  await toggleChatPin(chat.id, false)
  assert.deepEqual(await readFromIndexedDB("chats", chat.id), {
    ...chat, model: "orlon/other", pinned_at: null,
  })

  await deleteFromIndexedDB("chats", chat.id)
  await assert.rejects(toggleChatPin(chat.id, true), /no longer on this device/)
  assert.deepEqual(await readFromIndexedDB("chats"), [other])
})
