const GUEST_CHAT_KEY = "guestChatId"

export function clearGuestChatId(deleted?: Set<string>) {
  if (typeof window === "undefined") return
  try {
    if (deleted && !deleted.has(localStorage.getItem(GUEST_CHAT_KEY) ?? "")) return
    localStorage.removeItem(GUEST_CHAT_KEY)
  } catch {
    // Private mode with storage disabled.
  }
}

/**
 * Resets client-side new-chat state when starting a fresh conversation.
 * Guests are limited to one chat; signed-in users can always start a new one.
 */
export function triggerNewChat(options?: { signedIn?: boolean }): boolean {
  if (typeof window === "undefined") return true
  if (!options?.signedIn) {
    try {
      if (localStorage.getItem(GUEST_CHAT_KEY)) {
        window.dispatchEvent(new Event("orlon:guest-chat-limit"))
        return false
      }
    } catch {
      // Private mode with storage disabled.
    }
  }
  window.dispatchEvent(new Event("orlon:new-chat"))
  return true
}
