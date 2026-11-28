/**
 * A new chat is named after its first message. The create-chat endpoint
 * stores at most 200 characters; trimming here keeps every caller under
 * that limit, and counts code points so a cut never splits an emoji.
 */
export const CHAT_TITLE_MAX = 200

export function cleanChatTitle(value: string | null | undefined): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim()
  if (!text) return "New Chat"
  return Array.from(text).slice(0, CHAT_TITLE_MAX).join("").trimEnd()
}
