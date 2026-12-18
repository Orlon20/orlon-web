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
import { isStandingAnswerPreference } from "./answer-preference"

const CURRENT =
  /\b(latest|today|tonight|nowadays|current(?:ly)?|news|prices?|pricing|costs?|stocks?|shares?|weather|forecast|releases?|versions?|changelog|scores?|live score|schedules?|who won|election|this (?:week|month|year)|recent(?:ly)?|up[- ]to[- ]date|right now|status|outage|down right now|exchange rate|interest rate|trending|open today|hours today|near me|202[4-9]|20[3-9]\d)\b/i
// What happens to a company or a service changes from week to week: closures,
// bankruptcies, layoffs, takeovers, recalls, outages.
/**
 * A question about this person's own conversations ("have i ever talked about
 * opencode before", "did i mention my sister"). Memory answers it; a web
 * search only finds strangers' pages about the same words.
 */
const ABOUT_OUR_CHATS =
  /\b(?:have|did|do)\s+(?:i|we)\s+(?:ever\s+)?(?:talk(?:ed)?|ask(?:ed)?|mention(?:ed)?|tell|told|say|said|bring|brought|share|shared|discuss(?:ed)?|chat(?:ted)?)\b|\b(?:what|when)\s+(?:did|have)\s+(?:i|we)\s+(?:say|said|talk|talked|ask|asked|mention|mentioned|discuss|discussed)\b|\b(?:do|can)\s+you\s+(?:remember|recall)\b|\b(?:last time|in (?:another|a previous|an earlier|my other) chats?)\b/i

/**
 * General advice the model already knows: tips, ideas, ways, habits,
 * strategies. "Give me 5 tips to focus while studying" was searched, and the
 * answer opened by explaining that the results were a forum landing page.
 * Checked after the current-facts signals, so "tips for the latest iphone"
 * still searches, and never for products or prices ("best laptops").
 */
const GENERAL_ADVICE =
  /\b(?:tips?|ideas?|ways?|advice|habits?|strategies|strategy|techniques?|suggestions?|steps)\b[^.?!\n]{0,40}\b(?:to|for|on|about|when|while|that)\b/i
const ADVICE_SUBJECT_IS_A_PRODUCT =
  /\b(?:buy|price|prices|deal|deals|laptops?|phones?|cars?|headphones|cameras?|tvs?|apps?|software|tools?|websites?|hotels?|restaurants?|stocks?|crypto)\b/i

export const DEVELOPMENTS =
  /\b(?:going out of business|out of business|bankrupt(?:cy)?|chapter 11|closing (?:down|stores?|locations?|shops?)|shut(?:ting)? down|layoffs?|laid off|acquir(?:ed|es|ing|isition)|merg(?:er|ing)|lawsuit|recall(?:ed|s)?|still (?:open|around|in business|alive|available)|discontinued)\b|^(?:is|are)\s+\S+(?:\s+\S+)?\s+(?:down|offline|dead)\b/i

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
  /\b(write|draft|rewrite|compose|email|letter|essay|poem|story|translate|summari[sz]e|explain|how (?:do|can|should) (?:i|we)|how to|code|function|class|javascript|typescript|python|css|html|regex|sql|debug|fix|cors|webhook|crashing|hanging|slow|429|refactor|optimi[sz]e|brainstorm|outline|pros and cons|unit test|type error|stack trace|interactive|calculator|widget|turn this into|executive summary|solve|calculate|equation|integral|derivative|prove|multiply|divide|tagline|slogan|jingle|headline|brand name|product name|haiku|limerick)\b/i
/** A unit conversion: arithmetic on numbers already in the message. */
const UNITS =
  /\b(?:convert|how many)\b[^.!?\n]{0,40}\b(?:miles?|km|kilometres?|kilometers?|pounds?|lbs?|kg|kilograms?|ounces?|oz|grams?|feet|foot|inches?|metres?|meters?|centimetres?|centimeters?|celsius|fahrenheit|kelvin|litres?|liters?|ml|millilit(?:re|er)s?|gallons?|pints?|quarts?|cups?|tablespoons?|teaspoons?|tbsp|tsp|ozs|yards?|acres?|hectares?|mph|kph|km\/h|stone)\b/i
/**
 * Making a thing, rather than asking about the world.
 *
 * "Build me a tool to compare mortgage payments" used to reach the search
 * layer because it contains "compare". The material is in the request; a
 * lookup only adds latency and citations to work the person is about to own.
 * This is checked after current-facts signals, so "explain the latest React
 * release" still searches.
 */
const BUILDING =
  /\b(?:build|make|create|generate|write|code|develop|design|scaffold|prototype|implement)\b[^.!?\n]{0,50}\b(?:tool|widget|calculator|converter|dashboard|simulator|tracker|planner|app|application|page|component|script|function|class|program|game|interface|ui|form|chart|spreadsheet|template|workflow|automation|endpoint|bot|macro|snippet)\b|\b(?:calculator|converter|dashboard|simulator|tracker|planner|checklist|template)\b[^.!?\n]{0,40}\b(?:for|to|that)\b/i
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
  /^\s*(?:please\s+)?(?:improve|imrpove|improv|imporve|polish|refine|tighten|edit|revise|reword|rephrase|proofread|proof-read|clean up|fix|shorten|condense|trim|expand|rewrite|re-?write|restructure|format|summari[sz]e|paraphrase|translate)(?:\s+(?:this|the\s+following))?(?:\s+(?:to|in|into|by|for)\s+[^:\n]{1,40})?\s*:/i
// The text to work on is pasted into the message itself.
const PASTED = /(?::\s*\n?\s*\S{20,})|(?:^|\n)\s*>|\n\s*["“]|(?:here(?:'s| is) (?:my|the|a) (?:text|draft|paragraph|email|copy|version))/i
/**
 * Common informal spellings, so "whats the capital of australia" and "is 7/11
 * going out of business" are read like their tidy versions. Only unambiguous
 * forms: a rewrite that can change meaning ("sum" -> "some") does not belong.
 */
const INFORMAL_NORMALIZATIONS: Array<[RegExp, string]> = [
  [/\bwat\b/gi, "what"],
  [/\bwhats\b/gi, "what is"],
  [/\bwhos\b/gi, "who is"],
  [/\bwheres\b/gi, "where is"],
  [/\bhows\b/gi, "how is"],
  [/\b(is|was|does|did|do|are|has|have|can|could|would|should|wo|were)nt\b/gi, "$1n't"],
  [/\bcant\b/gi, "can't"],
  [/\bim\b/gi, "i'm"],
  [/\bive\b/gi, "i've"],
  [/\bur\b/gi, "your"],
  [/\bu\b/gi, "you"],
  [/\bpls\b|\bplz\b/gi, "please"],
  [/\bthx\b/gi, "thanks"],
  [/\brn\b/gi, "right now"],
  [/\bhw\s+to\b/gi, "how to"],
  [/\btmrw?\b|\btomoro+w?\b/gi, "tomorrow"],
  [/\bnite\b/gi, "night"],
  [/\brecc?om+end/gi, "recommend"],
  [/\bwich\b/gi, "which"],
  [/\bbecuase\b|\bcuz\b/gi, "because"],
  [/\bcalc\b/gi, "calculate"],
  [/\berr\b/gi, "error"],
  [/\bprob\b/gi, "problem"],
]

export function normalizeInformal(text: string): string {
  let out = text.trim()
  for (const [re, replacement] of INFORMAL_NORMALIZATIONS) {
    out = out.replace(re, replacement)
  }
  return out
}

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

// A bare follow-up command with only a pronoun or a bare verb ("expand it as
// much as you can", "make it longer", "continue", "summarize this"): the
// material is earlier in the chat or was never supplied. There is nothing to
// look up, and on a first turn it must not trigger a web search or a request to
// work on Orlon's own instructions.
const BARE_EDIT =
  /^(?:(?:please|can you|could you|would you|will you)\s+)?(?:(?:expand|elaborate|continue|keep going|go on|shorten|condense|trim|rephrase|reword|rewrite|re-?write|improve|polish|refine|summari[sz]e|summarise|paraphrase|translate|simplify|clarify|explain|detail|expound|fix|correct)(?:\s+(?:on|it|this|that|them|those|everything|more|further|fully|out|up|again|please|for me|(?:as\s+much|as\s+far|as\s+long)\s+as\s+(?:you\s+can|possible)|(?:to|into|in)\s+[a-z][a-z\s-]{0,20}))*|(?:make|take)\s+(?:it|this|that|them|those)\s+(?:longer|shorter|clearer|better|simpler|more\s+detailed|more\s+professional|less\s+formal|(?:as\s+(?:long|detailed)\s+as\s+(?:you\s+can|possible))|[\w\s-]{0,30}(?:more|less|longer|shorter|clearer|better))|(?:more|longer|shorter|simpler|better|deeper|in\s+more\s+detail|again|continue))[\s.!?]*$/i

export function isBareEditRequest(text: string): boolean {
  return BARE_EDIT.test(normalizeInformal(text).trim())
}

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

// Textbook knowledge: stable, well-documented facts with no current-fact
// marker. Searching for these adds a round trip and, on providers with a
// built-in web plugin, a billed search, to answer something the model knows.
const TEXTBOOK =
  /^(?:what|who)\s+(?:is|are|was|were)\s+(?:the\s+)?(?:capital|population|currency|official language|meaning|definition|boiling point|melting point|speed of light|largest|smallest|longest|tallest|deepest|formula for|difference between)\b|\bwhat does\s+[^?]{2,40}\s+mean\b|^(?:define|explain|describe)\b|^(?:how|why)\s+(?:do|does|did|is|are|can)\s+[a-z][a-z\s'-]{2,50}\s+(?:work|happen|form|grow|spread|evolve|fly|float|burn|exist|change|move|die|breathe|sleep)(?:\s+[a-z]+){0,2}\s*\??$/i
const PERSONAL_STATEMENT =
  /^(?:please\s+)?(?:remember(?:\s+that)?\s+|note\s+that\s+|fyi[,:]?\s+|for\s+context[,:]?\s+|(?:what(?:'?s|\s+is|\s+did)|who(?:'?s|\s+is)|where(?:'?s|\s+is))\s+(?:my\b|i\b|we\b)|(?:can|do)\s+you\s+(?:remember|know)\s+(?:my\b|what\s+i\b)|my\s+(?:name|friend(?:'s|s)?\s+name|freind(?:'s|s)?\s+name|dog(?:'s|s)?\s+name|cat(?:'s|s)?\s+name|age|job|role|goal|favorite|favourite|preference|timezone|birthday|email|phone)\s+(?:is|are)\b|i(?:'m|\s+am|\s+live|\s+work|\s+use|\s+prefer|\s+like|\s+love|\s+hate|\s+usually|\s+always|\s+never)\b|call\s+me\b)/i

/** Words that only say when. In "I feel sad today" they ask for nothing. */
const WHEN =
  /\b(?:today|tonight|nowadays|currently|recently|right now|this (?:week|month|year))\b/gi
/** Someone telling Orlon about themselves, rather than asking for something. */
const ABOUT_ME =
  /^(?:i|i'm|i’m|i've|i’ve|my)\b(?![^.!\n]*\b(?:(?:need|want|wanna|like|have) (?:to )?(?:know|find|see|check|learn|info(?:rmation)?|details)|looking for|wonder(?:ing)?|curious|heard|saw|read)\b)/i
/** A job for Orlon to do with what it was given, not a question to look up. */
const COMMAND =
  /^(?:please\s+|(?:can|could|will|would) you (?:please\s+)?)?(?:reply|respond|answer|say|repeat|plan|help|play|pretend|act|imagine|let['’]?s|role-?play|be|talk|teach|quiz|test|count|guess|sort|organi[sz]e|turn|give me|tell me (?:a|an|something)|motivate|cheer|encourage|walk me through|roast|rate|continue|keep going|go on|use|make|create|come up with|think|choose|pick|invent|complete|finish|simplify)\b/i
/** A choice only the person's own situation answers: "what should I cook". */
const PERSONAL_CHOICE =
  /\b(?:should|shall|could|can|do|would) (?:i|we)\b|\bhelp me\b/i
/** A proper name or a product-like token ("Tokyo", "GPT-5", "rtx4090"). */
const NAMED_THING =
  /(?<![.!?:\n]\s*)(?<=\S\s)(?!I\b|I['’]|OK\b|ASAP\b|AM\b|PM\b|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b)\p{Lu}[\p{L}\d]+|\b[a-z]{2,}-?\d+[a-z]*\b/u

export function needsWebSearch(
  text: string,
  options: { enabled?: boolean; depth?: string } = {}
): boolean {
  const value = normalizeInformal(
    text.slice(0, 4000).replace(FENCED_CODE, "").trim().replace(LEADING_GREETING, "")
  )
  // An explicit depth is a per-turn tool choice. The general search toggle
  // still yields to a typed instruction to answer without sources.
  if (options.depth) return true
  if (NO_LOOKUP.test(value)) return false
  // "From now on keep your answers short" is an instruction to follow. It
  // was searched like a question and answered with an article about making
  // chatbots brief.
  if (isStandingAnswerPreference(value)) return false
  if (ABOUT_OUR_CHATS.test(value)) return false
  // Making a picture is creative work on the request itself. There is nothing
  // to look up, and a search before drawing only adds latency.
  if (imageIntent(value).kind !== "none") return false
  if (options.enabled) return true
  if (!value) return false
  // A supplied address is a page to read, not a reason to search.
  if (/https?:\/\//i.test(value)) return true
  if (EXPLICIT.test(value)) return true
  // "improve this: …", "shorten this to 50 words: …": the material is pasted
  // in the message. Words inside it ("today", "latest") describe the text, not
  // an information need, so this is checked before the current-facts signals.
  if (EDITING_PREFIX.test(value) || isFuzzyEditingPrefix(value)) return false
  if (
    ABOUT_ME.test(value) &&
    !value.includes("?") &&
    !CURRENT.test(value.replace(WHEN, "")) &&
    !DEVELOPMENTS.test(value) &&
    !LOOKUP.test(value) &&
    !DISCOVER.test(value)
  ) return false
  if (CURRENT.test(value) || DEVELOPMENTS.test(value)) return true
  if (BUILDING.test(value)) return false
  if (GENERAL_ADVICE.test(value) && !ADVICE_SUBJECT_IS_A_PRODUCT.test(value)) return false
  if (LOOKUP.test(value) || DISCOVER.test(value)) return true
  if (CASUAL.test(value) || SOCIAL.test(value) || PERSONAL_STATEMENT.test(value) || STATIC.test(value) || MATH_ONLY.test(value)) return false
  // A stable, textbook fact needs no lookup. This is checked after the
  // current-facts signals, so "what is the population of Tokyo this year"
  // still searches.
  if (TEXTBOOK.test(value)) return false
  // These requests can be answered from the supplied words or stable concepts.
  // Explicit lookup, current facts, recommendations and product comparisons already matched above.
  if (/\b(?:synonyms?|antonyms?|rhymes?|acronym|stand(?:s)? for|birthday wish(?:es)?|one[- ]sentence (?:wish|greeting))\b/i.test(value)) return false
  if (/\b(?:hobb(?:y|ies)|writing prompts?|story ideas?)\b/i.test(value) && /^(?:name|list|give|suggest|brainstorm)\b/i.test(value)) return false
  if (/^(?:what (?:causes?|is|are)|why (?:do|does|is|are)|how (?:do|does))\b/i.test(value) &&
      /\b(?:tides?|rainbows?|photosynthesis|leaves|pencils?|gravity|seasons|evaporation|condensation|HTTP [1-5]\d{2}|arrays?|stacks?|queues?)\b/i.test(value)) return false
  // A unit conversion is arithmetic on numbers already in the message.
  if (UNITS.test(value)) return false
  // Editing text the person already has never needs a lookup: the material is
  // in the message or in the last turn, and a search only adds latency and
  // citations to someone's own draft.
  if (EDITING.test(value) || EDITING_DEGREE.test(value)) return false
  if (PASTED.test(value) && EDITING.test(value)) return false
  // "expand it as much as you can", "make it longer", "continue": work on
  // material already supplied or referred to, never an information need.
  if (isBareEditRequest(value) && !CURRENT.test(value) && !LOOKUP.test(value)) return false
  // A short fragment such as "test" or "hello" is not an information need.
  if (value.length < 20 && !/[?]/.test(value)) {
    return false
  }
  // "Plan a 3 day workout", "reply with one word" and "what should I cook
  // with eggs" have nothing to find, and searching made people wait for the
  // first word. Naming a real place or product still allows a lookup.
  if (
    (COMMAND.test(value) || PERSONAL_CHOICE.test(value)) &&
    !NAMED_THING.test(value)
  ) return false
  // Unfamiliar companies, products, versions and other external facts are
  // exactly what the search layer is for. Leave the final search decision to
  // Orlon's existing intent check rather than suppressing it here.
  return true
}
