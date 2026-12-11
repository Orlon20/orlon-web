// Only these public labels can reach the activity line. Worker labels, queries,
// arguments, filenames and model reasoning never become presentation text.
const phases = {
  understanding: ["Understanding your request", "Understood your request"],
  documentReply: ["Waiting for the model to answer about your document", "Received the model’s response"],
  reasoning: ["Model is reasoning", "Finished reasoning"],
  generation: ["Waiting for the model", "Received the model’s response"],
  search: ["Searching the web", "Searched the web"],
  recent: ["Checking for recent information", "Checked for recent information"],
  pricing: ["Checking current prices", "Checked current prices"],
  sources: ["Reviewing relevant sources", "Reviewed a source"],
  comparison: ["Comparing information", "Compared information"],
  modelPricing: ["Comparing AI model pricing", "Compared AI model pricing"],
  image: ["Analyzing the uploaded image", "Analyzed the uploaded image"],
  file: ["Reading your document", "Read your document"],
  creation: ["Generating an image", "Generated an image"],
  model3d: ["Generating a 3D model", "Generated a 3D model"],
  retry: ["Starting another attempt", "Started another attempt"],
  weather: ["Checking the forecast", "Checked the forecast"],
  market: ["Checking market rates", "Checked market rates"],
  stock: ["Checking the stock price", "Checked the stock price"],
  data: ["Looking up live data", "Looked up live data"],
  calculation: ["Calculating the result", "Calculated the result"],
  memory: ["Updating saved memory", "Updated saved memory"],
  apps: ["Checking connected apps", "Checked connected apps"],
  image_search: ["Finding images", "Searched for images"],
  verify: ["Checking the answer", "Checked the answer"],
  social: ["Checking social media", "Checked social media"],
} as const

export type ActivityPhase = keyof typeof phases
export type ActivityState = "active" | "completed" | "failed" | "cancelled"
export type PublicActivity = {
  id: string
  phase: ActivityPhase
  state: ActivityState
  status?: string
}

function sanitizeCustomStatus(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  const cleaned = value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim()
  if (!cleaned || cleaned.length > 64 || /https?:\/\//i.test(cleaned)) return undefined
  return cleaned
}

export function initialActivityLabel(
  attachments?: { contentType?: string }[]
): string {
  if (!attachments?.length) return "Sending your message"
  if (attachments.some((file) => file.contentType?.startsWith("image/"))) {
    return "Sending your image"
  }
  return "Sending your document"
}

export function activityLabel(step: PublicActivity) {
  const [active, completed] = phases[step.phase]
  if (step.state === "failed") return `${active} · Failed`
  if (step.state === "cancelled") return `${active} · Stopped`
  if (step.status) return step.status
  return step.state === "active" ? active : completed
}

/**
 * The steps worth listing under a finished answer. The reply itself is not a
 * step, and an image or 3D model already appears as its own result, so
 * repeating "Generated an image" in a collapsed Activity list adds nothing.
 */
const SILENT_IN_HISTORY: ReadonlySet<ActivityPhase> = new Set([
  // "Understood your request" is true of every answer and says nothing.
  "understanding",
  "generation",
  "reasoning",
  "documentReply",
  "creation",
  "model3d",
])

export function activityHistory(steps: readonly PublicActivity[]) {
  return steps.filter(
    (step) => !SILENT_IN_HISTORY.has(step.phase) && step.state !== "active"
  )
}

export function publicActivity(
  id: unknown,
  phase: unknown,
  state: unknown,
  status?: unknown
): PublicActivity | null {
  if (typeof id !== "string" || !id || id.length > 120 ||
      typeof phase !== "string" || !Object.hasOwn(phases, phase) ||
      (state !== "active" && state !== "completed" && state !== "failed" && state !== "cancelled")) return null
  const custom = sanitizeCustomStatus(status)
  return custom
    ? { id, phase: phase as ActivityPhase, state, status: custom }
    : { id, phase: phase as ActivityPhase, state }
}

/** A fresh tracker for each upstream attempt. Map opaque tool IDs to local
 * numbers so parallel calls stay distinct without sending provider data. */
export function activityTracker(prompt: string, attempt: number) {
  const pricing = /\b(?:price|prices|pricing|costs?)\b/i.test(prompt)
  const modelPricing = pricing && /\b(?:ai|llm|model|models|gpt|claude|gemini)\b/i.test(prompt)
  const recent = /\b(?:latest|recent|today|current)\b/i.test(prompt)
  const calls = new Map<string, PublicActivity>()
  let lastSequence = 0
  let readDocument = false
  return (data: Record<string, unknown>): PublicActivity | null => {
    if (typeof data.id !== "string" || data.id.length > 160) return null
    const previous = calls.get(data.id)
    if (!previous && calls.size >= 64) return null
    let phase = previous?.phase ?? data.phase
    if (phase === "generation" && readDocument) phase = "documentReply"
    if (phase === "search") phase = pricing ? "pricing" : recent ? "recent" : phase
    if (phase === "comparison" && modelPricing) phase = "modelPricing"
    if (phase === "creation" && typeof data.label === "string" && data.label.includes("3D")) phase = "model3d"
    const step = publicActivity(
      previous?.id ?? `${attempt}-${calls.size + 1}`,
      phase,
      data.state,
      data.customStatus
    )
    if (!step) return null
    if (typeof data.sequence === "number") {
      if (!Number.isSafeInteger(data.sequence) || data.sequence <= lastSequence) return null
      lastSequence = data.sequence
    }
    if (previous && (previous.state === step.state || previous.state !== "active")) return null
    if (step.phase === "file" && step.state === "completed") readDocument = true
    calls.set(data.id, step)
    return step
  }
}
