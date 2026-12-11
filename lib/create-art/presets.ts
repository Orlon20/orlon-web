export type ArtStyleId =
  | "enhance"
  | "illustration"
  | "ui_mockup"
  | "diagram"
  | "render3d"
  | "photoreal"
  | "watercolor"
  | "concept"

export type GuideOverlayId =
  | "none"
  | "thirds"
  | "perspective"
  | "mobile"
  | "browser"

export type ArtStylePreset = {
  id: ArtStyleId
  label: string
  hint: string
  directive: string
  quickPrompts: readonly string[]
}

export const ART_STYLES: readonly ArtStylePreset[] = [
  {
    id: "enhance",
    label: "Polish & Refine",
    hint: "Keep your sketch layout while upgrading lines, lighting & form",
    directive:
      "Transform and elevate this rough sketch into a finished, cleanly rendered artwork while strictly preserving the exact composition, pose, perspective, and elements drawn by the user.",
    quickPrompts: [
      "Clean linework & studio lighting",
      "Soft golden hour shadows",
      "High-contrast editorial shading",
    ],
  },
  {
    id: "ui_mockup",
    label: "UI Mockup",
    hint: "Turn hand-drawn wireframes into a crisp product interface",
    directive:
      "Convert this hand-drawn wireframe sketch into a clean, modern, high-resolution software UI design mockup with crisp typography, balanced spacing, subtle card elevation, and cohesive dark/light hierarchy while keeping every drawn panel and button in its exact sketched position.",
    quickPrompts: [
      "Clean minimalist SaaS dashboard",
      "Sleek modern iOS app screen",
      "E-commerce product detail layout",
    ],
  },
  {
    id: "diagram",
    label: "Clean Diagram",
    hint: "Turn rough boxes & arrows into an editorial technical visual",
    directive:
      "Redraw this rough whiteboard sketch as a crisp, clean presentation-ready technical diagram with sharp geometry, consistent stroke weights, legible layout alignment, and muted professional accents while keeping every node and arrow connection faithful to the sketch.",
    quickPrompts: [
      "Clean technical architecture diagram",
      "Isometric product explainer graphic",
      "Minimalist monochrome blueprint",
    ],
  },
  {
    id: "render3d",
    label: "3D Product Render",
    hint: "Industrial design materials, softbox lighting & subtle AO",
    directive:
      "Convert the drawn object into a tactile 3D industrial design studio render with realistic materials, softbox reflections, subtle ambient occlusion, and clean studio depth.",
    quickPrompts: [
      "Matte anodized aluminum & oak",
      "Matte ceramic minimalist object",
      "Frosted glass & brushed steel",
    ],
  },
  {
    id: "illustration",
    label: "Illustration",
    hint: "Expressive shading, clean contours & vibrant palette",
    directive:
      "Reimagine this sketch as a polished modern digital illustration with confident linework, harmonious lighting, soft volumetric shading, and rich color depth while preserving the exact layout.",
    quickPrompts: [
      "Warm storybook palette",
      "Flat geometric vector style",
      "Detailed anime key visual",
    ],
  },
  {
    id: "photoreal",
    label: "Photorealistic",
    hint: "Natural materials, realistic lighting & depth of field",
    directive:
      "Render the scene sketched in the reference image as a realistic photograph with authentic surface textures, physical lighting, soft shadows, and natural depth while keeping every object in place.",
    quickPrompts: [
      "Natural window light photo",
      "Moody architectural interior",
      "Macro studio product shot",
    ],
  },
  {
    id: "watercolor",
    label: "Watercolor",
    hint: "Translucent washes, paper grain & fine ink contours",
    directive:
      "Turn this drawing into an expressive watercolor and ink painting on textured cold-press paper, keeping all proportions and key shapes from the sketch intact.",
    quickPrompts: [
      "Botanical notebook study",
      "Urban ink & wash sketch",
      "Soft pastel botanical wash",
    ],
  },
  {
    id: "concept",
    label: "Concept Art",
    hint: "Painterly brushwork, atmospheric depth & rim light",
    directive:
      "Develop this sketch into cinematic concept art with painterly brushwork, atmospheric perspective, rim lighting, and cohesive environment mood while following the sketch structure.",
    quickPrompts: [
      "Atmospheric twilight sci-fi",
      "Cozy misty mountain vista",
      "Dramatic rim-lit character",
    ],
  },
] as const

export const GUIDE_OVERLAYS: readonly { id: GuideOverlayId; label: string }[] = [
  { id: "none", label: "No guide" },
  { id: "thirds", label: "Rule of thirds" },
  { id: "perspective", label: "Perspective horizon" },
  { id: "mobile", label: "Phone UI frame" },
  { id: "browser", label: "Web UI frame" },
] as const

export const PALETTE_SWATCHES = [
  "#111827",
  "#ffffff",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#06b6d4",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#a16207",
  "#64748b",
] as const

export type PaperTone = {
  id: "white" | "cream" | "charcoal"
  label: string
  hex: string
}

export const PAPER_TONES: readonly PaperTone[] = [
  { id: "white", label: "White", hex: "#ffffff" },
  { id: "cream", label: "Warm Paper", hex: "#faf6ee" },
  { id: "charcoal", label: "Dark Slate", hex: "#14161a" },
] as const

export const ART_TO_3D_STORAGE_KEY = "orlon:art-to-3d-ref"

/** The image service reads this much of a prompt and drops the rest. */
export const MAX_IMAGE_PROMPT = 700

/** True of every style: what a sketch is, and what must not survive it. */
const SKETCH_RULES =
  "The reference is a rough sketch: keep each element's place, size and direction, fill the whole frame, and leave no sketch strokes, guide lines, captions or watermarks."

/**
 * The subject comes first: it steers the picture most, it is what the library
 * shows as the picture's title, and it can never be the part that is cut off.
 */
export function buildImprovePrompt(userNotes: string, styleId: ArtStyleId): string {
  const preset = ART_STYLES.find((s) => s.id === styleId) ?? ART_STYLES[0]
  const rest = `${preset.directive} ${SKETCH_RULES}`
  const subject =
    userNotes
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_IMAGE_PROMPT - rest.length - 2)
      .replace(/[.!?\s]+$/, "") || "Finished artwork from a sketch"
  return `${subject}. ${rest}`
}
