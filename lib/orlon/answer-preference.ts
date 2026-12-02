/**
 * A standing wish about how Orlon answers: "i want u to say things shorter",
 * "stop using emojis", "always explain step by step", "from now on be more
 * casual". Shared by memory (saved without the word "remember", the way
 * ChatGPT's memory picks it up) and by the turn's understanding (it is an
 * instruction to follow, never a question to search the web for).
 *
 * It must be about the answers and meant to last. "Make this shorter" edits
 * one reply, "write a short story" is a request, and "why is the sky always
 * blue" is a question; none of them count.
 *
 * No imports, so it can be used and tested anywhere.
 */

/** How a saved answer preference is marked among the person's notes. */
export const ANSWER_PREFERENCE = "Answer preference: "

/**
 * The saved answer preferences among a person's notes, as plain rules for the
 * model. They apply to every reply, so they are never ranked against the
 * question the way facts are.
 */
export function answerPreferencesIn(notes: string[]): string[] {
  return notes
    .filter((note) => note.startsWith(ANSWER_PREFERENCE))
    .map((note) => note.slice(ANSWER_PREFERENCE.length).trim())
    .filter(Boolean)
    .slice(-6)
}

/** Words that describe how an answer is written, not what it is about. */
const STYLE =
  "short|shorter|brief|briefer|concise|long|longer|detailed|more detail|less detail|in[- ]depth|simple|simpler|easier|casual|formal|friendly|professional|chill|emojis?|bullets?|bullet points?|lists?|tables?|headings?|step[- ]by[- ]step|examples?|metric|imperial|units|jargon|eli5|like (?:i'?m|im) \\w+|slang|wordy|rambl\\w*|to the point|tl;?dr|sources|citations|in (?:english|spanish|french|german|portuguese|italian|arabic|hindi|chinese|japanese|korean)"

/** A message that opens with a lasting rule: "always…", "never…", "stop…", "don't…". */
const OPENS_AS_RULE = new RegExp(
  `^(?:please\\s+|pls\\s+|plz\\s+|ok\\s+|okay\\s+)?(?:always|never|stop|quit|no more|don'?t|dont|do not)\\b[^?]{0,60}\\b(?:${STYLE})\\b`,
  "i"
)

/** "from now on", "going forward", "in future chats": explicitly lasting. */
const FROM_NOW_ON = new RegExp(
  `\\b(?:from now on|going forward|from here on|in (?:the )?future|in future (?:chats|answers|replies)|every time|each time|whenever you answer)\\b[^?]{0,80}\\b(?:${STYLE})\\b|\\b(?:${STYLE})\\b[^?]{0,80}\\b(?:from now on|going forward|from here on|in (?:the )?future|every time|each time)\\b`,
  "i"
)

/** "keep your answers short", "make your replies more casual". */
const ABOUT_YOUR_ANSWERS = new RegExp(
  `\\b(?:keep|make|have)\\s+(?:your|ur|all|the|all your)\\s+(?:answers?|replies|responses|messages|explanations?)\\b[^?]{0,30}\\b(?:${STYLE})\\b`,
  "i"
)

/** "i want u to say things shorter", "can you always use metric". */
const ASKS_FOR_A_HABIT = new RegExp(
  `\\b(?:i|we)\\s+(?:want|need|would like|'d like|d like|prefer)\\s+(?:you|u)\\s+to\\s+(?:always\\s+|start\\s+|stop\\s+|never\\s+)?(?:keep|be|say things|say stuff|answer|reply|respond|talk|explain things|use|give me answers)\\b[^?]{0,30}\\b(?:${STYLE})\\b|\\b(?:can|could|would)\\s+(?:you|u)\\s+(?:always|never|stop|start)\\b[^?]{0,40}\\b(?:${STYLE})\\b|\\b(?:you|u)\\s+(?:should|need to|must|gotta)\\s+(?:always|never|stop|start)\\b[^?]{0,40}\\b(?:${STYLE})\\b|\\bi\\s+(?:like|prefer|want)\\s+(?:short|shorter|brief|long|longer|detailed|simple|simpler|casual|formal)\\s+(?:answers|replies|responses|explanations)\\b`,
  "i"
)

/** One reply being edited, not a habit: "make this shorter". */
const ONE_OFF_EDIT =
  /\b(?:make|rewrite|shorten|lengthen|change|redo|fix|edit|turn)\s+(?:this|that|it|these|those|the (?:above|last|previous|answer|reply|essay|text|email|paragraph))\b/i

export function isStandingAnswerPreference(text: string): boolean {
  const trimmed = text.trim().replace(/\s+/g, " ")
  if (trimmed.length < 8 || trimmed.length > 240) return false
  if (ONE_OFF_EDIT.test(trimmed)) return false
  return (
    OPENS_AS_RULE.test(trimmed) ||
    FROM_NOW_ON.test(trimmed) ||
    ABOUT_YOUR_ANSWERS.test(trimmed) ||
    ASKS_FOR_A_HABIT.test(trimmed)
  )
}
