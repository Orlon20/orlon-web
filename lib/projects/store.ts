import {
  readFromIndexedDB,
  readFromIndexedDBStrict,
  writeToIndexedDBStrict,
} from "@/lib/chat-store/persist"
import { parseProjects, type LocalProject } from "./model"

// Kept in the existing "sync" store under one key. The account vault moves
// it with the chats on sign-out, so projects are neither lost nor shared
// between accounts.
export const PROJECTS_STORAGE_KEY = "local-projects"

type Row = { id: string; items: LocalProject[] }

export async function readProjects(strict = false): Promise<LocalProject[]> {
  const read = strict ? readFromIndexedDBStrict : readFromIndexedDB
  const row = (await read<Row>(
    "sync",
    PROJECTS_STORAGE_KEY
  )) as Row | null
  return parseProjects(row?.items)
}

export async function writeProjects(items: LocalProject[]) {
  // Strict so a failed save rolls back the optimistic UI in the provider
  // instead of silently losing the change on reload.
  await writeToIndexedDBStrict<Row>("sync", {
    id: PROJECTS_STORAGE_KEY,
    items,
  })
}
