/**
 * Projects kept on this device: a name, optional instructions every chat in
 * the project follows, and the chats that belong to it (each chat records
 * its project in `project_id`). Pure helpers only, so they can be tested.
 */
export type LocalProject = {
  id: string
  name: string
  instructions: string
  created_at: string
  updated_at: string
}

export const PROJECT_NAME_MAX = 80
export const PROJECT_INSTRUCTIONS_MAX = 8_000

/** A name as stored: one line, trimmed, capped. Empty means invalid. */
export function cleanProjectName(value: unknown): string {
  if (typeof value !== "string") return ""
  return value.replace(/\s+/g, " ").trim().slice(0, PROJECT_NAME_MAX)
}

/** Instructions as stored: trimmed, capped, line breaks kept. */
export function cleanProjectInstructions(value: unknown): string {
  if (typeof value !== "string") return ""
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, PROJECT_INSTRUCTIONS_MAX)
}

/**
 * A stored timestamp as ISO: ISO strings, epoch seconds or milliseconds.
 * Anything unreadable is null so the caller can choose a fallback.
 */
export function projectTimestamp(value: unknown): string | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null
    // A finite epoch can still be outside the range Date can represent.
    return new Date(value < 1e12 ? value * 1000 : value).toJSON()
  }
  if (typeof value === "string" && value) {
    // Numeric strings are epoch values, not dates.
    if (/^\d+(?:\.\d+)?$/.test(value)) {
      return projectTimestamp(Number(value))
    }
    const ms = Date.parse(value)
    return Number.isNaN(ms) ? null : new Date(ms).toISOString()
  }
  return null
}

/** Only well-formed projects survive a read; anything else is dropped. */
export function parseProjects(raw: unknown): LocalProject[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: LocalProject[] = []
  for (const item of raw) {
    if (!item || typeof item !== "object") continue
    const p = item as Record<string, unknown>
    const id = typeof p.id === "string" ? p.id : ""
    const name = cleanProjectName(p.name)
    if (!id || !name || seen.has(id)) continue
    seen.add(id)
    const created =
      projectTimestamp(p.created_at) ?? projectTimestamp(p.updated_at) ?? new Date().toISOString()
    out.push({
      id,
      name,
      instructions: cleanProjectInstructions(p.instructions),
      created_at: created,
      updated_at: projectTimestamp(p.updated_at) ?? created,
    })
  }
  return sortProjects(out)
}

/** Most recently touched first. */
export function sortProjects(list: LocalProject[]) {
  return [...list].sort(
    (a, b) => +new Date(b.updated_at) - +new Date(a.updated_at)
  )
}
