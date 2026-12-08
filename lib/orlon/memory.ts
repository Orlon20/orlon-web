export type MemoryPreferences = {
  enabled: boolean
  history_enabled: boolean
}

export type SavedMemory = {
  id: string
  text: string
  project_id: string | null
}

export type AccountMemory = MemoryPreferences & {
  items: SavedMemory[]
  localOnly?: boolean
}

/** A line in the adaptive "how to answer you" profile. */
export type ProfileLine = {
  id: string
  /** "style", "topic", "goal" or "note" for learned lines. */
  kind?: string
  text: string
  /** How many times Orlon saw it, and in how many chats (learned lines only). */
  evidence?: number
  chats?: number
  updated_at?: string
}

/** What Orlon has learned about how to answer this person, and the lines they wrote themselves. */
export type AdaptiveProfile = {
  enabled: boolean
  memory_enabled: boolean
  yours: ProfileLine[]
  learned: ProfileLine[]
  learning: ProfileLine[]
  turns: number
}
