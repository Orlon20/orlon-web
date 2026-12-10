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

const FILLER =
  /^(?:(?:hey|hi|hello|ok(?:ay)?|so|please|pls|plz)[\s,!.]+|(?:can|could|would|will)\s+(?:you|u)\s+(?:please\s+|pls\s+)?|i\s+(?:want|need|would\s+like|'d\s+like)\s+(?:you\s+to\s+)|help\s+me\s+(?:to\s+)?)/i
const PICTURE =
  /^(?:generate|create|make|draw|design|give\s+me)\s+(?:me\s+)?(?:an?\s+|the\s+)?((?:image|picture|photo|pic|drawing|illustration|painting)\s+of\s+\S.*)$/i
const TITLE_LENGTH = 60

/**
 * The name a new chat gets from its first message, in the person's own words
 * but without the request around them: "can u check my emails" becomes
 * "Check my emails". Local and instant, with no model call. Only used when a
 * chat is created, so a name someone chose is never rewritten.
 */
export function titleFromMessage(message: string | null | undefined): string {
  const text = cleanChatTitle(message)
  let title = text
  for (let i = 0; i < 3; i++) {
    const next = title.replace(FILLER, "")
    if (next === title || !next.trim()) break
    title = next
  }
  title = title.replace(PICTURE, "$1")
  // The first sentence names the chat; what follows is detail.
  title = /^(.{12,}?)[.!?]\s/.exec(title)?.[1] ?? title
  const chars = Array.from(title)
  if (chars.length > TITLE_LENGTH) {
    const cut = chars.slice(0, TITLE_LENGTH).join("")
    const space = cut.lastIndexOf(" ")
    title = `${(space > 30 ? cut.slice(0, space) : cut).replace(/[\s,;:–—-]+$/, "")}…`
  }
  title = title.trim()
  if (!title) return text
  const [first, ...rest] = Array.from(title)
  // Leave names like "iPhone" and links as written.
  return /^(?:[a-z][A-Z]|https?:)/.test(title)
    ? title
    : first.toLocaleUpperCase() + rest.join("")
}
