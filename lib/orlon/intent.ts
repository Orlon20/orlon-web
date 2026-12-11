/**
 * Context-aware multi-intent classifier and tool/effort orchestrator.
 *
 * Scores semantic signals alongside conversation context and attachments rather
 * than relying on single-label keyword matching, and distinguishes image
 * generation, image retrieval, and image analysis cleanly.
 */
import { imageIntent } from "../create-image/intent"
import type { ConversationAnalysis } from "./context"
import { DEVELOPMENTS, needsWebSearch, normalizeInformal } from "./search-intent"
import { detectSocialIntent } from "../integrations/monid"

export type IntentKind =
  | "conversation"
  | "troubleshooting"
  | "research"
  | "creative_writing"
  | "coding"
  | "image_generation"
  | "image_retrieval"
  | "image_analysis"
  | "math"
  | "opportunity_discovery"
  | "follow_up"
  | "current_info"

export type ResponseStyle = "concise" | "technical" | "structured" | "creative"
export type EffortLevel = "low" | "medium" | "high"

export type IntentProfile = {
  intents: IntentKind[]
  primary: IntentKind
  tools: {
    webSearch: boolean
    imageGen: boolean
    imageSearch: boolean
    discover: boolean
    adaptiveUi: boolean
    social: boolean
  }
  responseStyle: ResponseStyle
  recommendedEffort: EffortLevel
  complexity: "low" | "medium" | "high"
}

const TROUBLESHOOTING_SIGNALS =
  /\b(error|exception|crash(?:ing|ed)?|fail(?:ing|ed)?|bug|broken|not working|doesn'?t work|won'?t (?:start|build|compile|load|run)|stack trace|traceback|undefined|nullpointer|timeout|hanging|stuck|so slow|too slow|why is (?:it|my|this)|fix (?:my|this))\b/i

const STATUS_OR_PROTOCOL_SIGNAL =
  /\b(?:401|403|404|429|(?:http|status|error)\s+50[023]|502|503|cors)\b/i

const DEFINITION_PREFIX =
  /^\s*(?:what(?:'s| is| does| are)|explain|define|meaning of)\b/i

const ACTIVE_FAILURE_CONTEXT =
  /\b(?:my|our|i(?:'m| am)|get(?:ting)?|return(?:s|ing)?|throw(?:s|ing)?|threw|seeing|hitting|fix|debug|solve|keeps?)\b/i

const CODING_SIGNALS =
  /\b(code|function|class|component|hook|api|endpoint|sql|query|regex|typescript|javascript|python|rust|golang|html|css|react|next\.?js|node|script|helper|batch|refactor|unit test|interface|architecture|webhook|project setup|schema|database|mobile|backend|frontend|type\s+\w+|```)\b/i

const CREATIVE_SIGNALS =
  /\b(story|poem|essay|lyrics|novel|fiction|screenplay|dialogue|character|creative|brainstorm|tagline|slogan|bedtime)\b/i

const MATH_SIGNALS =
  /\b(solve|calculate|calculator|compound interest|mortgage|convert\s+\d+|equation|integral|derivative|matrix|eigen|probability|variance|standard deviation|factorial|prime|modulo|algebra|calculus|geometry)\b|[-+]?\d+(?:\.\d+)?\s*(?:%\s+of|[%+\-*^=])\s*[-+]?\d+|\d\s+\/\s+\d|^\s*(?:what(?:'s| is)\s+)?\d+\/\d+\s*(?:[?=]|of\b|as\b|in\b|$)/i

const RESEARCH_SIGNALS =
  /\b(research|look up|compare|comparison|sources?|citations?|evidence|study|studies|paper|benchmark|history of|overview of|pros and cons|trade-?offs?|explain (?:how|why|what)|why does)\b/i

const CURRENT_SIGNALS =
  /\b(latest|today|tonight|nowadays|current(?:ly)?|news|prices?|pricing|weather|forecast|releases?|versions?|changelog|score|schedule|outage|exchange rate|interest rate|right now|202[4-9]|20[3-9]\d)\b/i

const DISCOVER_SIGNALS =
  /\b(jobs?|internships?|apprenticeships?|grants?|scholarships?|fellowships?|hackathons?|opportunit(?:y|ies)|hiring|vacanc(?:y|ies))\b/i

const IMAGE_RETRIEVAL_SIGNALS =
  /\b(?:show|find|send|get|pull|give)\s+(?:me\s+)?(?:some\s+|a\s+|few\s+)?(?:pictures?|photos?|images?|pics?)\s+(?:of|for)\b/i

const INTERACTIVE_REQUEST =
  /\b(calculator|converter|dashboard|planner|timer|quiz|flashcards?|chart|graph|simulator|slider|tracker|budgeter)\b/i

/**
 * The reasoning effort a turn actually needs.
 *
 * A greeting, a thank-you or a one-line factual question is answered just as
 * well with light reasoning, and asking for more only delays the first token.
 * An explicit "high" is the person's own choice and is never lowered. When the
 * turn is not trivial, the person's choice (or no choice at all, which leaves
 * the decision to the model) stands.
 */
export function effortForTurn(
  requested: EffortLevel | null | undefined,
  intent: Pick<IntentProfile, "recommendedEffort" | "complexity">
): EffortLevel | undefined {
  if (requested === "high") return "high"
  if (intent.complexity === "low") return "low"
  return requested ?? undefined
}

export function classifyIntent(
  rawText: string,
  options: {
    context?: ConversationAnalysis
    hasImageAttachment?: boolean
    hasFileAttachment?: boolean
    enableSearch?: boolean
    searchDepth?: string
    imageMode?: boolean
  } = {}
): IntentProfile {
  const text = normalizeInformal(rawText.slice(0, 4000))
  const intents: IntentKind[] = []

  const isGen =
    options.imageMode === true || imageIntent(text).kind !== "none"
  const isImageAnalysis = Boolean(options.hasImageAttachment && !isGen)
  const isImageRetrieval = !isGen && IMAGE_RETRIEVAL_SIGNALS.test(text)

  if (isGen) intents.push("image_generation")
  if (isImageAnalysis) intents.push("image_analysis")
  if (isImageRetrieval) intents.push("image_retrieval")
  const hasTroubleshootingStatus =
    STATUS_OR_PROTOCOL_SIGNAL.test(text) &&
    (!DEFINITION_PREFIX.test(text) || ACTIVE_FAILURE_CONTEXT.test(text))
  if (TROUBLESHOOTING_SIGNALS.test(text) || hasTroubleshootingStatus) {
    intents.push("troubleshooting")
  }
  if (CODING_SIGNALS.test(text)) intents.push("coding")
  if (MATH_SIGNALS.test(text)) intents.push("math")
  if (DISCOVER_SIGNALS.test(text)) intents.push("opportunity_discovery")
  if (CURRENT_SIGNALS.test(text) || DEVELOPMENTS.test(text)) intents.push("current_info")
  if (RESEARCH_SIGNALS.test(text)) intents.push("research")
  if (CREATIVE_SIGNALS.test(text)) intents.push("creative_writing")
  if (options.context?.isFollowUp) intents.push("follow_up")
  if (intents.length === 0) intents.push("conversation")

  const followUpWithoutSearch =
    Boolean(options.context?.isAnaphoric) &&
    !options.enableSearch &&
    !options.searchDepth &&
    !CURRENT_SIGNALS.test(text) &&
    !DEVELOPMENTS.test(text) &&
    !DISCOVER_SIGNALS.test(text) &&
    !/\b(?:ceo|founder|president|prime minister|net worth|market cap|head of|leader of|release date|when did|when is)\b/i.test(text) &&
    !/https?:\/\//i.test(text) &&
    !/\b(?:search|look ?up|google|browse|sources?|cite|citations?)\b/i.test(text)

  const imageOnlyRetrieval =
    isImageRetrieval &&
    !options.enableSearch &&
    !options.searchDepth &&
    !CURRENT_SIGNALS.test(text) &&
    !RESEARCH_SIGNALS.test(text)

  // One search decision. `needsWebSearch` already knows about current facts,
  // explicit lookups, building and editing; duplicating that reasoning here is
  // what let "build me a tool to compare mortgages" reach the search layer.
  const webSearch =
    !isGen &&
    !isImageAnalysis &&
    !followUpWithoutSearch &&
    !imageOnlyRetrieval &&
    needsWebSearch(text, {
      enabled: options.enableSearch,
      depth: options.searchDepth,
    })

  // Complexity & effort estimation (avoid wasting reasoning tokens on trivial turns).
  // Plain arithmetic is answered in one step; treating it as a maths turn only
  // adds reasoning latency to "what is 18% of 240?".
  const isArithmetic =
    /^(?:what(?:'s| is)\s+)?[-+]?\d+(?:\.\d+)?\s*(?:%\s*of|[%+\-*/^]|plus|minus|times|divided by|mod)\s*[-+]?\d+(?:\.\d+)?\s*[?]?$/i.test(
      text.trim()
    )
  const multiIntent = intents.filter((i) => i !== "follow_up").length >= 2
  const longOrAttached = text.length > 350 || Boolean(options.hasFileAttachment)
  const deepDomain =
    intents.includes("troubleshooting") ||
    intents.includes("coding") ||
    (intents.includes("math") && !isArithmetic) ||
    intents.includes("research")

  let complexity: "low" | "medium" | "high" = "low"
  if (!isArithmetic && (multiIntent || (deepDomain && longOrAttached))) {
    complexity = "high"
  } else if (
    !isArithmetic &&
    (deepDomain || webSearch || isImageAnalysis || text.length > 100)
  ) {
    complexity = "medium"
  }

  const recommendedEffort: EffortLevel =
    complexity === "high" ? "high" : complexity === "medium" ? "medium" : "low"

  let responseStyle: ResponseStyle = "concise"
  if (intents.includes("creative_writing")) {
    responseStyle = "creative"
  } else if (intents.includes("coding") || intents.includes("troubleshooting") || intents.includes("math")) {
    responseStyle = "technical"
  } else if (intents.includes("research") || multiIntent) {
    responseStyle = "structured"
  }

  return {
    intents,
    primary: intents[0],
    tools: {
      webSearch,
      imageGen: isGen,
      imageSearch: isImageRetrieval,
      discover: intents.includes("opportunity_discovery"),
      adaptiveUi: INTERACTIVE_REQUEST.test(text) && !isGen,
      // A social platform (or a link to one) the person is asking about: the
      // free Monid lookups answer this from live posts, not training data.
      social: Boolean(detectSocialIntent(text)) && !isGen && !isImageAnalysis,
    },
    responseStyle,
    recommendedEffort,
    complexity,
  }
}
