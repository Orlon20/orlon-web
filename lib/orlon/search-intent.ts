/**
 * Whether a turn should be allowed to use the web before answering.
 *
 * Most chat needs no lookup. A static explanation, code, maths, writing or a
 * greeting should reach the model immediately; only questions about changing
 * facts, explicit searches, current recommendations or sources should wait
 * for the search layer. This is deliberately conservative: when in doubt it
 * allows the search rather than silently lowering answer quality.
 */
const CURRENT =
  /\b(latest|today|tonight|current(?:ly)?|news|prices?|pricing|costs?|stocks?|shares?|weather|forecast|releases?|versions?|changelog|scores?|schedules?|who won|election|this (?:week|month|year)|recent(?:ly)?|up[- ]to[- ]date|right now|20[3-9]\d)\b/i
const LOOKUP =
  /\b(search|look ?up|google|browse|web|internet|official docs?|documentation|api reference|sources?|cite|citations?|compare|vs\.?|versus|best|top \d+|recommend(?:ation|ations)?|reviews?|specs?|specifications?|deals?|buy|shopping|ceo|founder|prime minister|president|head of|leader of|net worth|salary|market cap)\b/i
const DISCOVER =
  /\b(jobs?|internships?|apprenticeships?|grants?|scholarships?|fellowships?|hackathons?|opportunit(?:y|ies)|hiring|vacanc(?:y|ies))\b/i
const EXPLICIT =
  /\b(search (?:the )?web|search online|look (?:it|this|that) up|find (?:it|this|that) online)\b/i
const STATIC =
  /\b(write|draft|rewrite|compose|email|letter|essay|poem|story|translate|summari[sz]e|explain|how (?:do|can|should) (?:i|we)|how to|code|function|class|javascript|typescript|python|css|html|regex|sql|debug|solve|calculate|equation|integral|derivative|prove|multiply|divide)\b/i
const CASUAL =
  /^(?:hi|hello|hey|thanks|thank you|good (?:morning|afternoon|evening)|how are you|what's up|tell me a joke)\b/i
// A longer but still self-contained social instruction ("say hello in one short sentence").
const SOCIAL =
  /^(?:please\s+)?(?:(?:say|reply(?:\s+with)?|respond(?:\s+with)?|answer(?:\s+with)?)\s+(?:hello|hi|hey|thanks|thank you|a greeting|something (?:nice|kind|funny)|a (?:short\s+)?(?:greeting|sentence|compliment|joke))|(?:tell|give)\s+me\s+(?:a|one)\s+(?:short\s+)?(?:joke|compliment|greeting|sentence))\b/i

function isClearlyStatic(value: string) {
  return (
    CASUAL.test(value) ||
    SOCIAL.test(value) ||
    (STATIC.test(value) &&
      !CURRENT.test(value) &&
      !LOOKUP.test(value) &&
      !DISCOVER.test(value) &&
      !EXPLICIT.test(value))
  )
}

export function needsWebSearch(
  text: string,
  options: { enabled?: boolean; depth?: string } = {}
): boolean {
  if (options.enabled || options.depth) return true
  const value = text.trim().slice(0, 4000)
  if (!value) return false
  // A supplied address is a page to read, not a reason to search.
  if (/https?:\/\//i.test(value)) return true
  if (isClearlyStatic(value)) return false
  // A short fragment such as "test" or "hello" is not an information need.
  if (value.length < 20 && !/[?]/.test(value) && !EXPLICIT.test(value)) {
    return false
  }
  // Unfamiliar companies, products, versions and other external facts are
  // exactly what the search layer is for. Leave the final search decision to
  // Orlon's existing intent check rather than suppressing it here.
  return true
}
