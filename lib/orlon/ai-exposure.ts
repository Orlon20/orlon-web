/**
 * Validation for Orlon's AI exposure estimate (app/api/discover/ai-exposure).
 * The model's reply is untrusted: only a well-formed object with a numeric
 * score and a summary is accepted, every field is clamped, and the level is
 * derived from the score here, never taken from the model.
 */

export type AiExposure = {
  score: number
  level: "low" | "moderate" | "high"
  summary: string
  atRisk: string[]
  durable: string[]
}

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : ""
const list = (v: unknown) =>
  (Array.isArray(v) ? v : [])
    .map((x) => clean(x, 80))
    .filter(Boolean)
    .slice(0, 4)

export function parseExposure(text: string): AiExposure | null {
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start < 0 || end <= start) return null
  let data: Record<string, unknown>
  try {
    data = JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
  const raw = Number(data.score)
  if (!Number.isFinite(raw)) return null
  const score = Math.round(Math.min(100, Math.max(0, raw)))
  // Long summaries end at a sentence, never mid-phrase.
  const full = clean(data.summary, 2000)
  let summary = full.slice(0, 280)
  if (full.length > 280) {
    const end = Math.max(summary.lastIndexOf(". "), summary.lastIndexOf("! "), summary.lastIndexOf("? "))
    summary = end > 60 ? summary.slice(0, end + 1) : `${summary.replace(/\s+\S*$/, "")}…`
  }
  if (!summary) return null
  return {
    score,
    level: score >= 67 ? "high" : score >= 34 ? "moderate" : "low",
    summary,
    atRisk: list(data.atRisk),
    durable: list(data.durable),
  }
}

