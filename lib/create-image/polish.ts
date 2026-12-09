/**
 * A clean brief for the picture generator.
 *
 * People write requests ("Create a snowy mountain cabin under the northern
 * lights"); FLUX draws descriptions. This strips the request wrapper and, only
 * when the person named no style of their own, adds a few cues that suit the
 * subject: a scene gets a wide, cinematic composition, a logo stays flat and
 * clean, a portrait gets soft light. Nothing about the subject is changed or
 * invented, and an edit of an existing picture is passed through untouched.
 *
 * No imports, so it can be tested on its own.
 */

const REQUEST_WRAPPER =
  /^(?:(?:hey|hi|ok|okay)[,!]?\s+)?(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+(?:please\s+)?)?(?:(?:i\s+(?:want|need|would like|'d like)(?:\s+you)?\s+to\s+)?(?:create|generate|make|draw|paint|design|render|produce|imagine|visuali[sz]e|show)\s+(?:me\s+)?)?(?:(?:an?|the)\s+)?(?:(?:image|picture|photo|illustration|drawing|painting|render|artwork|art)\s+(?:of\s+)?(?:(?:an?|the)\s+)?)?/i

/** Words that mean the person already chose the look. */
const OWN_STYLE =
  /\b(?:style|styled|watercolou?r|oil|acrylic|pencil|charcoal|ink|sketch|anime|manga|cartoon|comic|pixar|disney|ghibli|3d|low poly|pixel art|vector|flat|minimal(?:ist)?|isometric|photo(?:graph|realistic|real)?|realistic|hyper-?realistic|cinematic|film|35mm|polaroid|vintage|retro|synthwave|cyberpunk|steampunk|art deco|art nouveau|impressionis\w*|surreal\w*|abstract|lineart|line art|clay|claymation|lego|voxel|neon|noir|black and white|monochrome|sepia|pastel)\b/i

const LOGO = /\b(?:logo|icon|emblem|badge|monogram|app icon|favicon|sticker|mascot)\b/i
const POSTER = /\b(?:poster|flyer|banner|cover|thumbnail|album art|book cover)\b/i
const PORTRAIT = /\b(?:portrait|headshot|selfie|face|person|man|woman|girl|boy|child|character|warrior|knight|wizard|princess|king|queen|astronaut|chef|avatar)\b/i
const SCENE = /\b(?:landscape|scene|scenery|view|skyline|city|town|village|street|cabin|house|castle|mountains?|forest|woods|jungle|desert|ocean|sea|beach|lake|river|waterfall|island|valley|sky|sunset|sunrise|night|aurora|northern lights|stars|galaxy|space|planet|storm|snow|rain|fog|garden|field|meadow|harbou?r|bridge|temple|ruins|underwater)\b/i

const CUES = {
  logo: "clean vector logo, simple bold shapes, flat colours, centered on a plain background, crisp edges",
  poster: "striking poster composition, bold focal point, balanced negative space, rich colour",
  portrait: "detailed portrait, soft directional light, shallow depth of field, natural skin tones, sharp focus on the eyes",
  scene: "wide cinematic composition, atmospheric depth, dramatic natural light, rich detail, photorealistic",
  general: "high detail, balanced composition, soft natural light, sharp focus",
} as const

/** The person's subject without the request around it, for titles and edits. */
export function imageSubject(request: string) {
  const text = request.replace(/\s+/g, " ").trim().replace(/[.!]+$/, "")
  const stripped = text.replace(REQUEST_WRAPPER, "").trim()
  const subject = stripped.length >= 3 ? stripped : text
  return subject.charAt(0).toUpperCase() + subject.slice(1)
}

export function polishImagePrompt(request: string, { edit = false } = {}) {
  // An edit is an instruction about a picture already there ("make it
  // warmer"); its verb is the point, so it goes through as written.
  if (edit) {
    const text = request.replace(/\s+/g, " ").trim().slice(0, 700)
    return text.charAt(0).toUpperCase() + text.slice(1)
  }
  const subject = imageSubject(request).slice(0, 700)
  if (OWN_STYLE.test(subject) && !LOGO.test(subject)) return subject
  const kind = LOGO.test(subject)
    ? "logo"
    : POSTER.test(subject)
      ? "poster"
      : PORTRAIT.test(subject) && !SCENE.test(subject)
        ? "portrait"
        : SCENE.test(subject)
          ? "scene"
          : "general"
  // The generator reads up to 700 characters; the person's words always fit.
  const room = 680 - subject.length
  const cues = room > 40 ? `, ${CUES[kind]}`.slice(0, room) : ""
  return `${subject}${cues}`
}
