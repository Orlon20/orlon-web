/**
 * Whether a turn is asking Orlon to make a picture.
 *
 * This decides routing, so it is deliberately careful rather than eager. A
 * false positive replaces a real answer with an image; a false negative lets
 * the model answer in prose, which is the safe failure. Everything here is
 * local and free, and it runs for every model, including ones with no tool
 * calling of their own.
 *
 * The hard part is not "make a logo" — it is telling these apart:
 *
 *   "Generate a good icon for it."          → make an image
 *   "Give me an SVG icon."                  → write code
 *   "Write a prompt for an image generator." → write text
 *   "Find an existing picture of Earth."     → search
 *   "What's wrong with this logo?"           → discuss
 *
 * Each of those contains an image word and a verb, so the decision is made by
 * precedence: an explicit requested format wins, then a meta or retrieval
 * request, then a question about an existing picture, and only then making
 * one.
 */

/** What the turn wants, and the prompt to hand the generator. */
export type ImageIntent =
  | {
      kind: "generate"
      /** A complete prompt, ready for the image service. */
      prompt: string
      /** One word for logs and tests. */
      reason: string
    }
  | {
      kind: "edit"
      /** A complete prompt. The subject is merged in when there is no image. */
      prompt: string
      /** True when an attached or earlier image is the thing being changed. */
      hasReference: boolean
      reason: string
    }
  | { kind: "none"; reason: string }

export type ImageContext = {
  /** The person's previous message, for "make an icon for it". */
  previousUser?: string
  /** The title or prompt of the last picture in this conversation. */
  previousImage?: string | null
  /** True when this message carries an attached image. */
  hasAttachment?: boolean
}

/* ── Vocabulary ─────────────────────────────────────────────────────────── */

/** Things a picture generator can produce. */
const ARTIFACTS = [
  "images?",
  "pictures?",
  "photos?",
  "photographs?",
  "illustrations?",
  "drawings?",
  "artwork",
  "art",
  "logos?",
  "icons?",
  "wallpapers?",
  "posters?",
  "banners?",
  "avatars?",
  "thumbnails?",
  "portraits?",
  "sketches",
  "renders?",
  "renderings?",
  "mockups?",
  "mock-ups?",
  "stickers?",
  "emojis?",
  "emoji",
  "sprites?",
  "textures?",
  "album covers?",
  "book covers?",
  "cover art",
  "hero images?",
  "backgrounds?",
  "scenes?",
  "concept art",
  "key art",
  "photo ?realistic (?:image|render|picture)",
  // Everyday words for the same thing.
  "pics?",
  "pfps?",
  "selfies?",
  "paintings?",
  "cartoons?",
  // The same nouns in Spanish, French, German, Italian and Portuguese.
  "imagen(?:es)?",
  "imagem",
  "imagens",
  "bild(?:er)?",
  "immagin[ei]",
  "dibujos?",
  "dessins?",
  "ilustraci[oó]n",
  "fotos?",
] as const

const ARTIFACT = new RegExp(`\\b(?:${ARTIFACTS.join("|")})\\b`, "i")

/** Verbs that make something new. */
const CREATE_VERB =
  /\b(?:generate|create|make|design|produce|craft|mock ?up|come up with|give me|i (?:want|need|would like)|can you (?:make|create|do|draw|generate)|crea|cr[ée]a(?:me)?|genera(?:me)?|haz(?:me)?|cr[ée]e|cr[ée]ez|fais(?:-moi)?|g[ée]n[èe]re|erstelle|generiere|mach|gera|cria|fai)\b/i

/**
 * Verbs that are inherently visual.
 *
 * "Draw a fox" names no artifact and needs none: there is no reading of it
 * other than a picture. Diagram words are excluded, because "draw a flowchart"
 * is a structured piece, not an image.
 */
const DRAW_VERB =
  /\b(?:draw|paint|sketch|illustrate|doodle|render|caricature|dib[uú]ja(?:me)?|dessine(?:-moi)?|dessinez|zeichne|disegna(?:mi)?|desenh[ae](?:-me)?|pinta(?:me)?)\b/i
const DIAGRAM_WORD =
  /\b(?:diagrams?|charts?|graphs?|flow ?charts?|wireframes?|sitemaps?|tables?|org charts?|mind ?maps?)\b/i
/**
 * "Draw" is mostly figurative in writing: a conclusion, a comparison, a line,
 * attention, inspiration. None of those is a picture.
 *
 * Two shapes: a phrasal verb ("draw on", "draw up", "draw out", "draw from"),
 * and "draw a <abstract noun>". A real drawing request names something visible,
 * so the abstract list is what separates them.
 */
const DRAW_FIGURATIVE = new RegExp(
  [
    // Phrasal verbs, unless the thing being drawn on is a real surface.
    String.raw`\b(?:draw|draws|drawing|drew)\s+(?:on|from|upon|up|out|down|near|together)\b(?!\s*(?:the\s+)?(?:canvas|paper|page|screen|board|wall))`,
    // "draw a conclusion", "draw attention", "draw a blank".
    String.raw`\b(?:draw|draws|drawing|drew)\s+(?:(?:a|an|the|some)\s+)?(?:conclusions?|comparisons?|parallels?|parallel|lines?|blanks?|distinctions?|connections?|analog(?:y|ies)|inferences?|lessons?|insights?|attention|inspiration|breath)\b`,
    // "paint a picture of the future" is a metaphor; "paint a picture of a
    // harbour at dusk" is not.
    String.raw`\b(?:paint|paints|painting|painted)\s+a\s+(?:picture|portrait)\s+of\s+(?!a\b|an\b|the\b)`,
    // A picture made of words: "paint me a picture with words", "in prose".
    String.raw`\b(?:with|in|using|through)\s+(?:your\s+|my\s+)?(?:words|prose|text|writing|poetry|a poem)\b`,
    // Rendering text or markup is formatting, not a picture.
    String.raw`\brender(?:s|ed|ing)?\s+(?:(?:this|that|the|my|these|those|it|as)\s+)?(?:markdown|html|latex|tex|math|equations?|templates?|pages?|json|text|code|components?|lists?|tables?|output|below|above)\b`,
  ].join("|"),
  "i"
)

/** Natural image-edit phrasings that only apply when an image is actually present. */
const IMAGE_REF_EDIT =
  /\b(?:turn\s+(?:the|this|that|it|him|her|them)\b|replace\b.{1,60}\bwith|swap\b|remove\b|erase\b|recolou?r\b|crop\b|blur\b|brighten\b|darken\b|make\s+(?:the|this|that|it|him|her|them)\b|add\s+(?:a|an|some|more)\b|put\s+(?:a|an)\b|(?:add|apply|give|put)\b[^.!?\n]{0,40}\bcolou?rs?\b|colou?ri[sz]e\s+(?:this|that|it|them|the)\b|colou?r\s+(?:this|that|it|them|the|in|up)\b|(?:paint|fill|shade|tint)\b[^.!?\n]{0,40}\b(?:with|in|to|it|this|that|them|the)\b)/i

const IMAGE_NON_VISUAL =
  /\b(?:code|error|bug|function|script|equation|formula|math|answer|explain|solve|translate)\b/i

/** Verbs that change something that already exists. */
const EDIT_VERB =
  /\b(?:redesign|redraw|restyle|remix|rework|revise|recreate|edit|change|modify|update|tweak|adjust|improve|refine|iterate|redo|re-?do|regenerate|upscale|enhance|clean ?up)\b/i

/** Words that point back at something already on screen. */
const REFERENCE =
  /\b(?:it|its|this|that|these|those|them|they|the (?:same|previous|last|above|earlier)|previous|last one)\b/i

/** Asking for a further one, which only makes sense with one already there. */
const ANOTHER =
  /\b(?:another|one more|again|version|variation|variant|iteration|instead|redo|re-?do)\b/i

/** How to change it, when the change is the whole message. */
const EDIT_DEGREE =
  /\b(?:more|less|cleaner|clean|simpler|simple|realistic|real|photorealistic|brighter|darker|lighter|warmer|cooler|bigger|smaller|sharper|smoother|softer|bolder|minimal|minimalist|modern|professional|cartoon|flat|3d|vintage|detailed|stylised|stylized)\b/i

/** A format the person asked for by name: write code, not a picture. */
const EXPLICIT_FORMAT =
  /\b(?:svg|svgz|html|css|jsx|tsx|react|canvas|base64|data ?uri|ascii|ascii art|figma|sketch file|xml|webp bytes|png bytes|ico file|favicon\.ico|programmatic(?:ally)?|in code|as code|with code|code for|component)\b/i

/** Asking for the words, the tool or the advice rather than the picture. */
const META =
  /\b(?:prompt|prompts|midjourney|dall-?e|stable diffusion|firefly|leonardo|image generator|ai (?:image|art) (?:generator|tool|app)|which (?:tool|app|generator|service)|what (?:tool|app|generator|service)|how (?:do|can|should) (?:i|you|we) (?:make|create|generate|design|draw)|how to (?:make|create|generate|design|draw)|best way to (?:make|create|generate|design)|tips for (?:making|creating|generating|designing)|tutorial|guide to (?:making|creating|generating)|write (?:me )?(?:a|the) prompt|describe (?:a|the) (?:image|picture) (?:for|to))\b/i

/** Finding a picture that already exists. */
const RETRIEVAL =
  /\b(?:find (?:me )?(?:an? )?(?:existing|real|actual|original)|find (?:me )?(?:a |an )?(?:picture|photo|image|photograph|logo) of|search (?:for )?(?:images?|pictures?|photos?)|look (?:for|up) (?:a |an )?(?:picture|photo|image)|show me (?:a |an )?(?:picture|photo|image|photograph) of|where (?:can|do) i (?:find|get|download)|stock (?:photo|image|picture)|download (?:a|an|the) (?:image|picture|photo)|what (?:is|was) the (?:picture|photo|image))\b/i

/** Asking about a picture rather than asking for one. */
const DISCUSSION =
  /\b(?:explain|describe|analyse|analyze|interpret|critique|review|evaluate|what(?:'s| is| are) (?:in|wrong with|the meaning)|why (?:is|does|do) (?:this|that|it)|how (?:does|do) (?:this|that|it) (?:work|look)|tell me about|what do you (?:think|see)|compare (?:this|these)|read (?:the text|this))\b/i

/**
 * A described scene with no image word: "Create a snowy mountain cabin under
 * the northern lights", "generate a sunset over the ocean". Only a creation
 * verb that opens the request, a concrete visual subject or style, and no
 * other kind of deliverable count, so "create a study plan" or "make a
 * dragon story" stay text.
 */
const SCENE_OPENING =
  /^(?:please\s+)?(?:(?:can|could)\s+you\s+)?(?:create|generate|make|design|imagine|visuali[sz]e)\s+(?:me\s+)?(?:an?|the|some)\s+\S/i
const SCENE_SUBJECT =
  /\b(?:cabins?|cottages?|houses?|castles?|villages?|cit(?:y|ies)|skylines?|streets?|mountains?|forests?|woods|jungles?|deserts?|oceans?|seas?|beach(?:es)?|lakes?|rivers?|waterfalls?|islands?|landscapes?|scener?y|sunsets?|sunrises?|northern lights|aurora|sky|skies|stars|starry|galax(?:y|ies)|nebula|planets?|space|moon|clouds?|storms?|rain|snow|snowy|fog|foggy|mist|misty|night|dusk|dawn|garden|flowers?|trees?|dragons?|unicorns?|creatures?|monsters?|robots?|astronauts?|knights?|wizards?|warriors?|characters?|cats?|dogs?|fox(?:es)?|wolf|wolves|owls?|horses?|birds?|tigers?|lions?|anime|cyberpunk|steampunk|fantasy|sci-?fi|watercolou?r|oil painting|cinematic|photorealistic|neon|pixel art|low poly|isometric)\b/i
const NOT_A_PICTURE =
  /\b(?:website|web ?page|app|application|plan|list|essay|story|stories|poem|song|lyrics|script|function|program|code|email|letter|table|spreadsheet|schedule|budget|resume|cv|quiz|summary|outline|recipe|workout|playlist|game|bot|presentation|slides?|document|report|survey|form|database|names?|slogan|tagline|password|account|business|company|strategy|itinerary|timeline|chart|diagram|study|lesson|course|curriculum|essay|paragraph|description|caption|bio|post|tweet|joke)\b/i

const CODE_DELIVERABLE =
  /\b(?:functions?|programs?|scripts?|class(?:es)?|methods?|apis?|components?|endpoints?|algorithms?|modules?|hooks?|shaders?)\b/i

/** Explicit text-editing prefixes like "improve: ...", "rewrite: ...", "fix: ...". */
const TEXT_REWRITE =
  /^(?:please\s+)?(?:improve|rewrite|reword|rephrase|polish|edit|proofread|fix|shorten|expand|summarize|summarise|translate)\s*:/i

/* ── Helpers ────────────────────────────────────────────────────────────── */

const tidy = (value: string) =>
  value
    .replace(/\s+/g, " ")
    .replace(/^[\s"'“”]+|[\s"'“”]+$/g, "")
    .trim()

/** Code fences mean the person is working in code, whatever the wording. */
const FENCED = /^ {0,3}(`{3,}|~{3,})[^\r\n]*\n[\s\S]*?(?:^ {0,3}\1[ \t]*$|(?![\s\S]))/m

/**
 * A request that is really "draw me the thing we were just talking about".
 *
 * "Make an icon for it" carries no subject; the subject is the previous turn.
 * The merged prompt keeps the earlier wording and adds the new instruction, so
 * the generator sees both.
 */
function mergeContext(message: string, context: ImageContext): string {
  const base = tidy(context.previousImage || context.previousUser || "")
  if (!base) return message
  if (base.toLowerCase().includes(message.toLowerCase())) return base
  return `${base}. ${message}`
}

/* ── The decision ───────────────────────────────────────────────────────── */

/**
 * Classifies one turn.
 *
 * Order matters and is the whole design: the exclusions are checked before the
 * request, so a sentence that both mentions a picture and asks for code is
 * answered with code.
 */
export function imageIntent(
  text: string,
  context: ImageContext = {}
): ImageIntent {
  const message = tidy(text.slice(0, 4000))
  if (!message) return { kind: "none", reason: "empty" }

  // A fenced block is work, not a brief.
  if (FENCED.test(message)) return { kind: "none", reason: "code" }

  const artifact = ARTIFACT.test(message)
  const create = CREATE_VERB.test(message)
  const edit = EDIT_VERB.test(message)

  // 1. A named format. "Give me an SVG icon" wants code, and code is what the
  //    model writes better than a picture generator draws.
  if (EXPLICIT_FORMAT.test(message)) {
    return { kind: "none", reason: "asked-for-format" }
  }

  // 2. The words, the tool or the advice instead of the picture.
  if (META.test(message)) return { kind: "none", reason: "meta" }

  // 3. A picture that already exists somewhere.
  if (RETRIEVAL.test(message)) return { kind: "none", reason: "retrieval" }

  // 4. A question about a picture. Only a real generation verb escapes this,
  //    because "describe a logo and then make it" is a generation request.
  if (DISCUSSION.test(message) && !create) {
    return { kind: "none", reason: "discussion" }
  }

  // Something to change must actually exist. A pronoun alone is not a target:
  // "make it cleaner" in a fresh chat is not a request for a picture. And an
  // earlier plain-text turn ("why did u say that") is not a picture either —
  // only an attached image, an earlier generated image, or an earlier message
  // that itself described a visual subject can be edited as an image.
  const hasImage = Boolean(context.hasAttachment || context.previousImage)
  const previousText = tidy(context.previousUser || "")
  const previousLooksVisual =
    Boolean(previousText) &&
    !CODE_DELIVERABLE.test(previousText) &&
    !NOT_A_PICTURE.test(previousText) &&
    (ARTIFACT.test(previousText) ||
      (DRAW_VERB.test(previousText) && !DRAW_FIGURATIVE.test(previousText)) ||
      SCENE_SUBJECT.test(previousText))
  const hasSubject = hasImage || previousLooksVisual
  const target = context.hasAttachment
    ? "attached image"
    : context.previousImage
      ? "earlier image"
      : previousLooksVisual
        ? "earlier request"
        : ""

  // 5. Changing something already there: an edit verb, a degree ("warmer",
  //    "cleaner"), or "another version" — each needs a picture to act on.
  //    Explicit text-rewrite / code / non-picture deliverables are never image
  //    edits unless the message itself names an image artifact.
  const nonVisualTextEdit =
    !artifact &&
    (TEXT_REWRITE.test(message) ||
      CODE_DELIVERABLE.test(message) ||
      NOT_A_PICTURE.test(message))
  const asksForChange =
    edit ||
    ANOTHER.test(message) ||
    EDIT_DEGREE.test(message) ||
    (hasImage && IMAGE_REF_EDIT.test(message) && !IMAGE_NON_VISUAL.test(message))
  if (hasSubject && asksForChange && !nonVisualTextEdit) {
    return {
      kind: "edit",
      // With a reference image the picture carries the subject; the message is
      // the instruction. Without one, the earlier subject has to travel in the
      // prompt or the generator has nothing to work from.
      prompt: hasImage ? message : mergeContext(message, context),
      hasReference: hasImage,
      reason: `edit-${target.replace(" ", "-")}`,
    }
  }

  // Code is never a picture, even when it "renders" or makes "icons".
  if (CODE_DELIVERABLE.test(message)) return { kind: "none", reason: "code-request" }

  // 6. Making a new one. A drawing verb is enough on its own; otherwise an
  //    artifact noun is needed, with a creation verb or as the whole request
  //    ("a wallpaper of a lake at night").
  if (DRAW_VERB.test(message) && !DIAGRAM_WORD.test(message) && !DRAW_FIGURATIVE.test(message)) {
    return { kind: "generate", prompt: message, reason: "draw-verb" }
  }
  const bareRequest =
    /^(?:an?|the|some)\s+\w/i.test(message) ||
    /^(?:pics?|pictures?|photos?|images?|illustrations?|drawings?|paintings?|renders?|portraits?|wallpapers?)\s+of\s+\S/i.test(message)
  if (artifact && (create || bareRequest)) {
    // "Make an icon for it" names no subject, so the earlier turn supplies it.
    const needsSubject =
      REFERENCE.test(message) && !context.hasAttachment && !context.previousImage
    return {
      kind: "generate",
      prompt: needsSubject ? mergeContext(message, context) : message,
      reason: create ? "artifact-verb" : "artifact-request",
    }
  }

  // 7. A described scene with no image word at all.
  if (
    SCENE_OPENING.test(message) &&
    SCENE_SUBJECT.test(message) &&
    !NOT_A_PICTURE.test(message)
  ) {
    return { kind: "generate", prompt: message, reason: "scene" }
  }

  return { kind: "none", reason: artifact ? "no-request" : "not-an-image" }
}

/** True when this turn should make or change a picture. */
export function wantsImage(text: string, context: ImageContext = {}): boolean {
  return imageIntent(text, context).kind !== "none"
}
