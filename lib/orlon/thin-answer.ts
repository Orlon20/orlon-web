/**
 * Whether an answer that went looking came back without what it needed, so
 * the chat route can redo it once at Orlon's thorough Research depth.
 */
// "I couldn't find / confirm…", "my sources only…", "no reliable data…":
// the answer says the information it needed wasn't found.
const THIN =
  /\b(?:can(?:no|['’])t|could(?:n['’]t| not)|unable to|(?:was|were)(?:n['’]t| not) able to|don['’]t have|do not have|did(?:n['’]t| not))\b[^.\n]{0,80}?\b(?:find|confirm|verify|access|retrieve|locate|pull|build|provide|look up|create|make|plot|chart|graph|answer)\b|\b(?:don['’]t|do not|doesn['’]t|does not)\s+(?:have|include|contain|list|show)\b[^.\n]{0,60}?\b(?:figures|numbers|data|information|details|revenue|prices?|values|results)\b|\bonly (?:verified|confirmed|available) (?:number|figure|data|source)|\b(?:no|not enough|insufficient|limited)\s+(?:reliable\s+|live\s+|current\s+|up-to-date\s+|recent\s+)?(?:data|information|results|figures|numbers|sources)\b|\bsources?\s+(?:only|don['’]t|do not|didn['’]t|did not)\b|\blive data (?:is )?unavailable\b|\b(?:check|see|visit)\b[^.\n]{0,40}\b(?:investor[- ]relations|official (?:site|website|page))/i

/** Whether an answer that went looking came back without what it needed. */
export function isThin(text: string, searched: boolean) {
  if (!searched) return false
  const head = text.replace(/```[\s\S]*?```/g, "").slice(0, 1500)
  return THIN.test(head)
}
