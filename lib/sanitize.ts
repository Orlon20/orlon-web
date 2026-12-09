/**
 * Cleans a user's message before it is stored.
 *
 * Messages are only ever shown as text: React escapes them and the Markdown
 * renderer has raw HTML switched off, so markup in a message cannot run. This
 * used to run DOMPurify on a jsdom window, which added about 3.5 MB to the
 * server bundle (slowing every worker start) and also deleted legitimate text
 * such as an HTML snippet someone asked about. It now removes only control
 * characters that have no place in a chat message, keeping tabs and line
 * breaks.
 */
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

export function sanitizeUserInput(input: string): string {
  return input.replace(CONTROL_CHARACTERS, "")
}
