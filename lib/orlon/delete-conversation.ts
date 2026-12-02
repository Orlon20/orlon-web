import { getCachedMessages } from "@/lib/chat-store/messages/api"
import { fetchClient } from "@/lib/fetch"
import { conversationOf } from "@/lib/orlon/chat-annotations"

/**
 * Chats go through Orlon's pipeline, which keeps its own copy, and a signed-
 * in person's chats may also sit in the account's sync store. When a chat is
 * deleted here, both copies are removed, so it neither stays on Orlon's side
 * nor comes back with the next sync. Best effort: a chat Orlon never saw, or
 * one it can't reach right now, is still deleted here.
 */
export async function deleteOrlonCopy(chatId: string) {
  await deleteOrlonCopies([chatId])
}

/** The same for many chats, with bounded concurrency. */
export async function deleteOrlonCopies(chatIds: string[]) {
  const ids: string[] = []
  const conversations: string[] = []
  for (const chatId of chatIds) {
    ids.push(chatId)
    try {
      const messages = await getCachedMessages(chatId)
      const id = conversationOf(messages as { annotations?: unknown }[])
      if (id) {
        conversations.push(id)
        ids.push(id)
      }
    } catch {
      /* no local messages: nothing more to find */
    }
  }

  let next = 0
  const remove = async () => {
    while (next < conversations.length) {
      const id = conversations[next++]
      await fetchClient(`/api/orlon/conversations/${id}`, {
        method: "DELETE",
      }).catch(() => null)
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, conversations.length) }, remove))

  if (ids.length) {
    await fetchClient("/api/orlon/sync/forget", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }).catch(() => null)
  }
}
