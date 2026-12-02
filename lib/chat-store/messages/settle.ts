/**
 * The conversation to save once a reply settles.
 *
 * `useChat` throttles message updates, so when its status turns "ready" the
 * rendered list can still be one timer behind: missing the end of the answer
 * and the final annotations. The message `onFinish` receives is always the
 * complete one, so it replaces whatever copy of the same id the snapshot has.
 *
 * A reply the snapshot never rendered is appended only when it is the answer
 * to the last turn shown (the list ends with the person's message); a reply
 * that was since replaced is never brought back.
 *
 * No imports, so it can be tested on its own.
 */
type Saved = { id: string | number; role: string }

export function withFinishedReply<T extends Saved>(
  messages: T[],
  finished: T | null
): T[] {
  if (!finished) return messages
  const at = messages.findIndex((m) => String(m.id) === String(finished.id))
  if (at >= 0) {
    if (messages[at] === finished) return messages
    const next = messages.slice()
    next[at] = finished
    return next
  }
  if (messages.at(-1)?.role === "user") return [...messages, finished]
  return messages
}
