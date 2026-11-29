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
      typeof p.created_at === "string" ? p.created_at : new Date(0).toISOString()
    out.push({
      id,
      name,
      instructions: cleanProjectInstructions(p.instructions),
      created_at: created,
      updated_at: typeof p.updated_at === "string" ? p.updated_at : created,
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
