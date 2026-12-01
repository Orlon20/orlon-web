/**
 * Adaptive UI: when to offer a generated interface.
 *
 * The model decides what to render — it writes an adaptive block when an
 * interface explains the answer better than prose. This module decides the
 * cheaper question first: whether the turn is worth offering the option at
 * all. That gate is what keeps ordinary conversation free of extra prompt
 * tokens and free of extra requests.
 *
 * Two rules follow from that:
 *
 * - The gate is deterministic and local. It costs no tokens and no latency,
 *   and it is the fallback when a model ignores the option entirely.
 * - Passing the gate is not an instruction to draw something. The prompt says
 *   plainly that most answers need no interface, and a model that ignores the
 *   block produces ordinary Markdown, which is the safe default.
 */

/**
 * A request where a working interface can beat prose.
 *
 * These are the strong signals: the person wants to move something, turn
 * something, or use something, rather than read an answer. They are not the
 * only reason an interface is offered (see `wantsAdaptive`), but they are the
 * cases where it is most likely to be the right choice.
 */
const INTERACTIVE_SIGNALS = [
  // A tool rather than an answer.
  /\b(build|make|create|give) me (a|an) (tool|widget|calculator|simulator|dashboard|playground|explorer|mini[- ]?app|game|prototype)\b/i,
  /\b(interactive|interactively|clickable|draggable|adjustable|playable)\b/i,
  /\b(interactive|intelligent|smart|dynamic|adaptive)[- ]?ui\b/i,
  // Parameters the person moves.
  /\b(slider|sliders|dial|knob|toggle|tune|adjust|play with|experiment with|what[- ]if|sensitivity)\b/i,
  /\b(change|vary|move|drag|set) (the|a|my|your)? ?(number|value|amount|angle|rate|price|budget|tip|percentage|parameter)\b/i,
  // Simulation and modelling.
  /\b(simulate|simulation|model (the|how)|projection|project (the|how)|forecast (the|how)|monte carlo|compound(ing)? over)\b/i,
  // Space and structure you need to see from more than one side.
  /\b(3d|three[- ]dimensional|rotate|orbit|zoom (in|around)|cross[- ]section)\b/i,
  /\b(map|route|itinerary|walk me through|floor ?plan|layout of)\b/i,
  // An explanation that is really a machine.
  /\b(how does .{3,40} work\b|step through|walk through (the )?(process|algorithm)|visuali[sz]e how)\b/i,
  /\b(spreadsheet|budget planner|tracker|calculator for)\b/i,
] as const

/**
 * A substantive request that might be better shown than told.
 *
 * An interface is offered here so the model can choose; it is not an
 * instruction to build one. Explaining, comparing, planning, sizing up data
 * and teaching are the shapes where a native piece sometimes falls short and a
 * purpose-built interface is the honest answer.
 */
const SHOWABLE =
  /\b(explain|understand|compare|contrast|difference|trade-?offs?|pros and cons|decide|choose|plan|planning|budget|schedule|timeline|estimate|calculate|work out|optimise|optimize|breakdown|distribution|trend|forecast|projection|how (?:does|do|would)|why (?:does|do)|teach|learn|walk me through|example|demonstrate|illustrate|show me)\b/i

/**
 * Work that must stay as text.
 *
 * Code is read, copied and run elsewhere; wrapping it in an iframe hides it
 * from the editor and the clipboard. Worked mathematics is checked line by
 * line. Editing the person's own words is a text task with the text already in
 * the message. None of these becomes an interface, however interactive the
 * wording is.
 */
const STAYS_TEXT =
  /\b(refactor|unit test|stack ?trace|compile|npm |pip |import |function|class |regex|sql query|write (the )?(code|script|query)|debug)\b|```/i

/** Small talk and one-line acknowledgements never need an interface. */
const CASUAL =
  /^(?:hi|hello|hey|thanks|thank you|cheers|ok|okay|sure|cool|nice|got it|great|perfect|yes|no|yep|nope)\b/i

/** Editing the person's own text: the material is already in the message. */
const EDITING_TEXT =
  /\b(?:improve|polish|refine|tighten|edit|revise|reword|rephrase|proofread|fix|correct|shorten|condense|trim|rewrite|re-?write)\b[^.?!\n]{0,60}\b(?:text|paragraph|sentence|copy|wording|draft|email|message|note|summary|resume|cv|cover letter|essay|post|caption|article)\b/i

/**
 * Whether this turn is worth offering an Adaptive UI interface.
 *
 * Offered on a substantive request, and on anything that clearly asks to move
 * or use something. The model makes the final call: it writes an interface only
 * when one genuinely beats the alternatives, and the prompt says so in as many
 * words. A model that declines produces ordinary Markdown, which is the safe
 * default.
 */
export function wantsAdaptive(latest: string): boolean {
  const text = latest.slice(0, 2000).trim()
  // A one-word message cannot carry a request for an interface.
  if (text.split(/\s+/).length < 4) return false
  if (CASUAL.test(text)) return false
  if (STAYS_TEXT.test(text)) return false
  if (EDITING_TEXT.test(text)) return false
  if (INTERACTIVE_SIGNALS.some((signal) => signal.test(text))) return true
  // A substantive request, not a passing remark or a one-line question.
  return text.split(/\s+/).length >= 8 && SHOWABLE.test(text)
}

/**
 * Whether Adaptive UI is offered on this deployment.
 *
 * On by default: it is Orlon's newest presentation path, and the model decides
 * per turn whether an interface earns its place. `ORLON_ADAPTIVE_UI=0` is the
 * rollback, and it gates generation only — a conversation that already contains
 * an adaptive block still renders it, so turning the switch off never breaks
 * saved chats.
 */
export function adaptiveUiEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.ORLON_ADAPTIVE_UI !== "0"
}

/** Which presentation paths a turn was offered, for the logs. */
export type AdaptiveDecision = {
  offered: boolean
  /** Why, in one word, so a log line stays short. */
  reason:
    | "flag-off"
    | "too-short"
    | "casual"
    | "stays-text"
    | "editing-text"
    | "not-interactive"
    | "native-covers"
    | "offered"
}

/**
 * Whether Adaptive UI is offered on this turn.
 *
 * `nativeKinds` is the set of native structured pieces already selected for
 * the turn (compare, chart, steps…). When one of those is present and the
 * person did not ask for something interactive, Adaptive UI is not offered:
 * the module itself says never to rebuild a chart, table, list or comparison,
 * so sending it would spend about 500 tokens on an instruction not to use the
 * feature and would put two conflicting presentations in front of the model.
 */
export function adaptiveDecision(
  latest: string,
  env: Record<string, string | undefined> = process.env,
  nativeKinds: readonly string[] = []
): AdaptiveDecision {
  if (!adaptiveUiEnabled(env)) return { offered: false, reason: "flag-off" }
  if (STAYS_TEXT.test(latest)) return { offered: false, reason: "stays-text" }
  if (EDITING_TEXT.test(latest)) return { offered: false, reason: "editing-text" }
  if (CASUAL.test(latest.trim())) return { offered: false, reason: "casual" }
  if (latest.trim().split(/\s+/).length < 4)
    return { offered: false, reason: "too-short" }
  if (!wantsAdaptive(latest)) return { offered: false, reason: "not-interactive" }
  const askedForTool = INTERACTIVE_SIGNALS.some((signal) => signal.test(latest))
  if (nativeKinds.length > 0 && !askedForTool)
    return { offered: false, reason: "native-covers" }
  return { offered: true, reason: "offered" }
}
