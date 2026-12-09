// One message is written to the database once.
//
// The reply is saved by the server, which owns the request and can hold the
// invocation open until the write lands (see `keepAlive`). The browser keeps
// its own copy in IndexedDB so a conversation renders instantly, and it must
// not also insert into `messages`: the two copies would drift, a refresh would
// show the turn twice, and the count of messages in a chat would be wrong.
//
// `addMessage` and `setMessages` in the store *can* write to the database.
// Nothing in the chat path calls them, and this test is what keeps it that way:
// the day someone wires one of them up, the duplicate appears here first.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

const store = read("lib/chat-store/messages/api.ts")
const provider = read("lib/chat-store/messages/provider.tsx")
const core = read("app/components/chat/use-chat-core.ts")
const route = read("app/api/chat/route.ts")

test("the browser's add-message path never inserts into the database", () => {
  const start = provider.indexOf("const cacheAndAddMessage")
  assert.ok(start > 0)
  // Bound the slice at the function's end so a following helper's body is
  // never inspected (the previous fixed window bled into saveAllMessages).
  const end = provider.indexOf("\n  const saveAllMessages", start)
  const body = provider.slice(start, end > 0 ? end : start + 1600)
  assert.ok(
    !/await saveMessages\(|await insertMessagesToDb\(|await insertMessageToDb\(/.test(body),
    "cacheAndAddMessage must only touch the local cache"
  )
  // `writeToIndexedDB` is strict-by-default and rethrows; assert the strict
  // cache write so a future lenient/silent swap fails here.
  assert.match(body, /writeToIndexedDBStrict/)
})

test("the chat path uses the cache helper, not a database writer", () => {
  assert.match(core, /cacheAndAddMessage/)
  assert.ok(
    !/\bsaveAllMessages\b/.test(core),
    "use-chat-core must not call the database-writing saveAllMessages"
  )
})

test("the store's database writers stay behind their own entry points", () => {
  // `addMessage` and `setMessages` are the only two functions allowed to insert.
  const insertCalls = [...store.matchAll(/await (insertMessageToDb|insertMessagesToDb)\(/g)]
  assert.equal(insertCalls.length, 2, "exactly two insert sites, one per entry point")
  for (const name of ["addMessage", "setMessages"]) {
    const start = store.indexOf(`export async function ${name}(`)
    assert.ok(start > 0, `${name} must still exist`)
    const body = store.slice(start, start + 400)
    assert.match(body, /await insertMessage(s)?ToDb\(/)
  }
})

test("the server saves the assistant reply exactly once per stream", () => {
  // One guard, set before the write, shared by every path that can end the
  // stream (finish, provider error, disconnect).
  assert.match(route, /let saved = false/)
  assert.match(route, /if \(saved \|\| !supabase \|\| reply\.length === 0\) return/)
  assert.match(route, /saved = true/)
})

test("a reply is persisted through the runtime's background lifetime", () => {
  // The write must outlive the response, or a fast client and a closed tab both
  // lose the answer.
  assert.match(route, /void keepAlive\(\s*storeAssistantMessage\(/)
  // And the person's own message is persisted the same way.
  assert.match(route, /const persistUserMessage = keepAlive\(/)
})

test("the person's message is written once, by the server", () => {
  const inserts = [...route.matchAll(/from\("messages"\)\s*\.insert/g)]
  assert.equal(inserts.length, 0, "the route inserts through its helpers, not inline")
  assert.match(route, /logUserMessage|persistUserMessage/)
})
