import { getCachedMessages } from "@/lib/chat-store/messages/api"
import { fetchClient } from "@/lib/fetch"
import { conversationOf } from "@/lib/orlon/chat-annotations"

/**
 * Chats go through Orlon's pipeline, which keeps its own copy. When a chat
 * is deleted here, that copy is deleted too. Best effort: a chat Orlon never
 * saw, or one it can't reach right now, is still deleted here.
 */
export async function deleteOrlonCopy(chatId: string) {
  try {
    const messages = await getCachedMessages(chatId)
    const id = conversationOf(messages as { annotations?: unknown }[])
    if (!id) return
    await fetchClient(`/api/orlon/conversations/${id}`, { method: "DELETE" })
  } catch {
    /* the local chat is deleted regardless */
  }
}
