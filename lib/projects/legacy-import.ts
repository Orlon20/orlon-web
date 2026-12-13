"use client"

import {
  cleanProjectInstructions,
  cleanProjectName,
  projectTimestamp,
  type LocalProject,
} from "./model"
import { readProjects, writeProjects } from "./store"

const MARKER = "orlon-projects-imported:v1:"

/**
 * The old interface kept project definitions in localStorage under
 * `orlon-projects:<username>`. On the same origin, bring them across once.
 * The old key is never removed, so rolling back still finds them.
 */
export async function importLegacyProjects(username?: string | null) {
  if (typeof window === "undefined") return 0
  const owner = username?.trim().toLowerCase() || "local"
  const marker = MARKER + owner
  try {
    if (localStorage.getItem(marker) === "1") return 0
  } catch {
    return 0
  }

  let raw: string | null = null
  try {
    raw =
      localStorage.getItem(`orlon-projects:${username || ""}`) ||
      (!username ? localStorage.getItem("orlon-projects") : null)
  } catch {
    return 0
  }
  if (!raw) {
    try {
      localStorage.setItem(marker, "1")
    } catch {
      // Storage blocked; retry on a later load.
    }
    return 0
  }

  let parsed: unknown = null
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = null
  }
  if (!Array.isArray(parsed)) {
    try {
      localStorage.setItem(marker, "1")
    } catch {
      // Storage blocked.
    }
    return 0
  }

  const current = await readProjects()
  const byId = new Map(current.map((project) => [project.id, project]))
  let added = 0
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue
    const value = item as Record<string, unknown>
    const id = typeof value.id === "string" ? value.id.slice(0, 80) : ""
    const name = cleanProjectName(value.name)
    if (!id || !name || byId.has(id)) continue
    const created = projectTimestamp(value.createdAt) ?? projectTimestamp(value.updatedAt) ?? new Date().toISOString()
    const updated = projectTimestamp(value.updatedAt) ?? created
    const project: LocalProject = {
      id,
      name,
      instructions: cleanProjectInstructions(value.instructions),
      created_at: created,
      updated_at: updated,
    }
    byId.set(id, project)
    added += 1
  }

  if (added > 0) await writeProjects([...byId.values()])
  try {
    localStorage.setItem(marker, "1")
  } catch {
    // A repeated import is idempotent.
  }
  return added
}
