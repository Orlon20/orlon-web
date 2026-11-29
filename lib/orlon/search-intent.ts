/**
 * Whether a turn should be allowed to use the web before answering.
 *
 * Most chat needs no lookup. A static explanation, code, maths, writing or a
 * greeting should reach the model immediately; only questions about changing
 * facts, explicit searches, current recommendations or sources should wait
 * for the search layer. This is deliberately conservative: when in doubt it
 * allows the search rather than silently lowering answer quality.
 */
import { imageIntent } from "../create-image/intent"

const CURRENT =
  /\b(latest|today|tonight|nowadays|current(?:ly)?|news|prices?|pricing|costs?|stocks?|shares?|weather|forecast|releases?|versions?|changelog|scores?|live score|schedules?|who won|election|this (?:week|month|year)|recent(?:ly)?|up[- ]to[- ]date|right now|status|outage|down right now|exchange rate|interest rate|trending|open today|hours today|near me|202[4-9]|20[3-9]\d)\b/i
const LOOKUP =
  /\b(search|look ?up|google|browse|web|internet|official docs?|documentation|api reference|sources?|cite|citations?|compare|vs\.?|versus|best|top \d+|recommend(?:ation|ations)?|reviews?|specs?|specifications?|deals?|buy|shopping|ceo|founder|prime minister|president|head of|leader of|net worth|salary|market cap)\b/i
const DISCOVER =
  /\b(jobs?|internships?|apprenticeships?|grants?|scholarships?|fellowships?|hackathons?|opportunit(?:y|ies)|hiring|vacanc(?:y|ies))\b/i
const EXPLICIT =
  /\b(search (?:the )?web|search online|look (?:it|this|that) up|find (?:it|this|that) online)\b/i
// Explicit limits in the person's request apply even with automatic search enabled.
const NO_LOOKUP =
  /(?:^|[,.!?\n]\s*)(?:please\s+)?(?:do not|don't|don’t|never)\s+(?:(?:search|browse)(?=[.!?]|$)|(?:search|browse|use)\s+(?:(?:the|any)\s+)?(?:web|internet|online(?: sources?)?)\b|look (?:it|this|that) up\b)|\bwithout (?:searching|browsing|using)\s+(?:(?:the|any)\s+)?(?:web|internet|online sources?)\b|(?:^|[,.!?\n]\s*)use only (?:the )?(?:attached|provided) (?:files?|documents?|text)\b/i
const FENCED_CODE =
  /^ {0,3}(`{3,}|~{3,})[^\r\n]*\n[\s\S]*?(?:^ {0,3}\1[ \t]*$|(?![\s\S]))/gm
const STATIC =
  /\b(write|draft|rewrite|compose|email|letter|essay|poem|story|translate|summari[sz]e|explain|how (?:do|can|should) (?:i|we)|how to|code|function|class|javascript|typescript|python|css|html|regex|sql|debug|fix|cors|webhook|crashing|hanging|slow|429|refactor|optimi[sz]e|brainstorm|outline|pros and cons|unit test|type error|stack trace|interactive|calculator|widget|turn this into|executive summary|solve|calculate|equation|integral|derivative|prove|multiply|divide)\b/i
const MATH_ONLY =
  /^(?:what(?:'s| is)\s+)?[-+]?\d+(?:\.\d+)?\s*(?:%\s+of|[%+\-*/^]|plus|minus|times|divided by|mod)\s*[-+]?\d+(?:\.\d+)?\s*[?]?$/i
// Editing text the person already has: their draft, a paragraph, a sentence, a
// summary. The text is right here, so there is nothing to look up — and a
// search on every "make this clearer" added latency and citations to work that
// needed neither.
const EDITING =
  /\b(?:improve|imrpove|improv|imporve|polish|refine|tighten|edit|revise|reword|rephrase|proofread|proof-read|clean up|fix|correct|shorten|condense|trim|expand|rewrite|re-?write|restructure|format)\b[^.?!\n]{0,60}\b(?:text|paragraph|sentence|copy|wording|draft|email|message|note|summary|resume|cv|cover letter|essay|post|caption|article|section|line|grammar|spelling|punctuation|tone|phrasing|writing)\b/i
// "Make this clearer", "make it more professional", "less formal": a change to
// something already supplied, named by a pronoun rather than a noun.
const EDITING_DEGREE =
  /\b(?:make|makes)\s+(?:it|this|that|these|those)\s+(?:more|less|clearer|clear|shorter|longer|simpler|simpler|formal|informal|professional|friendly|concise|punchy|direct|natural|readable|warmer|colder|specific|general)\b|\b(?:clearer|more concise|less formal|more formal|more professional|reads better|sound(?:s)? (?:friendlier|better|nicer|more))\b/i
const EDITING_PREFIX =
  /^\s*(?:please\s+)?(?:improve|imrpove|improv|imporve|polish|refine|tighten|edit|revise|reword|rephrase|proofread|proof-read|clean up|fix|shorten|condense|trim|expand|rewrite|re-?write|restructure|format|summari[sz]e|paraphrase|translate)(?:\s+(?:this|the\s+following))?\s*:/i
// The text to work on is pasted into the message itself.
const PASTED = /(?::\s*\n?\s*\S{20,})|(?:^|\n)\s*>|\n\s*["“]|(?:here(?:'s| is) (?:my|the|a) (?:text|draft|paragraph|email|copy|version))/i
const LEADING_GREETING = /^(?:hi|hello|hey|good (?:morning|afternoon|evening))[,!.]\s+(?=\S)/i
const CASUAL =
  /^(?:hi|hello|hey|thanks|thank you|good (?:morning|afternoon|evening)|how are you|what's up|tell me a joke)\b/i
// A longer but still self-contained social instruction ("say hello in one short sentence").
const SOCIAL =
  /^(?:please\s+)?(?:(?:say|reply(?:\s+with)?|respond(?:\s+with)?|answer(?:\s+with)?)\s+(?:hello|hi|hey|thanks|thank you|a greeting|something (?:nice|kind|funny)|a (?:short\s+)?(?:greeting|sentence|compliment|joke))|(?:tell|give)\s+me\s+(?:a|one)\s+(?:short\s+)?(?:joke|compliment|greeting|sentence))\b/i
const FUZZY_EDITING_VERBS = [
  "improve",
  "polish",
  "refine",
  "tighten",
  "revise",
  "reword",
  "rephrase",
  "proofread",
  "shorten",
  "condense",
  "expand",
  "rewrite",
  "restructure",
  "format",
  "summarize",
  "summarise",
  "paraphrase",
  "translate",
]

function editDistanceAtMost(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const curr = [i]
    let rowMin = curr[0]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      const val = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost)
      curr.push(val)
      if (val < rowMin) rowMin = val
    }
    if (rowMin > max) return false
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j]
  }
  return prev[b.length] <= max
}

function isFuzzyEditingPrefix(text: string): boolean {
  const m = text.match(/^\s*(?:please\s+)?([a-z]{4,14})(?:\s+(?:this|the\s+following))?\s*:/i)
  if (!m?.[1]) return false
  const word = m[1].toLowerCase()
  return FUZZY_EDITING_VERBS.some((verb) =>
    editDistanceAtMost(word, verb, word.length >= 6 ? 2 : 1)
  )
}

const PERSONAL_STATEMENT =
  /^(?:please\s+)?(?:remember(?:\s+that)?\s+|note\s+that\s+|fyi[,:]?\s+|for\s+context[,:]?\s+|(?:what(?:'?s|\s+is|\s+did)|who(?:'?s|\s+is)|where(?:'?s|\s+is))\s+(?:my\b|i\b|we\b)|(?:can|do)\s+you\s+(?:remember|know)\s+(?:my\b|what\s+i\b)|my\s+(?:name|friend(?:'s|s)?\s+name|freind(?:'s|s)?\s+name|dog(?:'s|s)?\s+name|cat(?:'s|s)?\s+name|age|job|role|goal|favorite|favourite|preference|timezone|birthday|email|phone)\s+(?:is|are)\b|i(?:'m|\s+am|\s+live|\s+work|\s+use|\s+prefer|\s+like|\s+love|\s+hate|\s+usually|\s+always|\s+never)\b|call\s+me\b)/i

export function needsWebSearch(
  text: string,
  options: { enabled?: boolean; depth?: string } = {}
): boolean {
  const value = text.slice(0, 4000).replace(FENCED_CODE, "").trim().replace(LEADING_GREETING, "")
  // An explicit depth is a per-turn tool choice. The general search toggle
  // still yields to a typed instruction to answer without sources.
  if (options.depth) return true
  if (NO_LOOKUP.test(value)) return false
  // Making a picture is creative work on the request itself. There is nothing
  // to look up, and a search before drawing only adds latency.
  if (imageIntent(value).kind !== "none") return false
  if (options.enabled) return true
  if (!value) return false
  // A supplied address is a page to read, not a reason to search.
  if (/https?:\/\//i.test(value)) return true
  if (EXPLICIT.test(value) || CURRENT.test(value) || LOOKUP.test(value) || DISCOVER.test(value)) return true
  if (CASUAL.test(value) || SOCIAL.test(value) || PERSONAL_STATEMENT.test(value) || STATIC.test(value) || MATH_ONLY.test(value)) return false
  // Editing text the person already has never needs a lookup: the material is
  // in the message or in the last turn, and a search only adds latency and
  // citations to someone's own draft.
  if (EDITING.test(value) || EDITING_DEGREE.test(value) || EDITING_PREFIX.test(value) || isFuzzyEditingPrefix(value)) return false
  if (PASTED.test(value) && EDITING.test(value)) return false
  // A short fragment such as "test" or "hello" is not an information need.
  if (value.length < 20 && !/[?]/.test(value)) {
    return false
  }
  // Unfamiliar companies, products, versions and other external facts are
  // exactly what the search layer is for. Leave the final search decision to
  // Orlon's existing intent check rather than suppressing it here.
  return true
}
