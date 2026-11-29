/**
 * One entry per message id, in order.
 *
 * A conversation is a list of distinct messages. The composer's optimistic
 * preview and the SDK's copy of the same turn can both reach a write, and when
 * they do the turn is stored twice under one id, which shows as the same
 * message twice in the conversation even though only one request was sent.
 *
 * Every path that persists or renders a conversation goes through this, so a
 * duplicate id can never reach storage or the screen, whichever path produced
 * it. The later copy wins, because it is the one that has finished streaming.
 *
 * This lives in its own module, with no imports, so it can be used by the
 * store and the chat hook alike and tested without either.
 */

type Identified = { id: string | number }

export function onePerId<T extends Identified>(messages: T[]): T[] {
  const byId = new Map<string, T>()
  for (const message of messages) byId.set(String(message.id), message)
  const unique = [...byId.values()]
  // Returning the original array when nothing was removed matters: the store
  // compares references to decide whether a render is needed at all.
  return unique.length === messages.length ? messages : unique
}
