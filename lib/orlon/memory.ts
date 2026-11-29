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
}
