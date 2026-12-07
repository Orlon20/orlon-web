"use client"

import {
  deleteFromIndexedDB,
  readFromIndexedDB,
  writeToIndexedDB,
} from "@/lib/chat-store/persist"
import { useEffect, useState } from "react"

/**
 * The last good copy of a list (your models, your images, the gallery
 * strip), kept on this device in the same store as chats, so it is cleared
 * with them on sign-out. Pages show it at once while the fresh copy loads,
 * instead of popping the section in a few seconds late.
 *
 * Read it before the query and pass it as `placeholderData` (real data
 * always wins); save the real data after the query.
 */
const SNAPSHOT_PREFIX = "snapshot:"
const idOf = (key: string) => `${SNAPSHOT_PREFIX}${key}`

export function useSnapshot<T>(key: string, enabled = true) {
  // Tagged with its key: after an account change the previous person's
  // snapshot is never returned while the new one loads.
  const [snapshot, setSnapshot] = useState<
    { key: string; value: T } | undefined
  >(undefined)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    readFromIndexedDB<{ id: string; value: T }>("sync", idOf(key))
      .then((row) => {
        const value = (row as { value?: T } | null)?.value
        if (alive && value !== undefined) setSnapshot({ key, value })
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [key, enabled])
  return enabled && snapshot?.key === key ? snapshot.value : undefined
}

/** Keeps the snapshot current; never saves placeholder data back. */
export function useSaveSnapshot<T>(key: string, data: T | undefined, fresh: boolean) {
  useEffect(() => {
    if (!fresh || data === undefined) return
    void writeToIndexedDB("sync", { id: idOf(key), value: data }).catch(() => {})
  }, [key, data, fresh])
}

/** Forget every saved list snapshot (all accounts) on this device. */
export async function clearSnapshots() {
  const rows = await readFromIndexedDB<{ id: string }>("sync")
  const ids = (Array.isArray(rows) ? rows : [])
    .map((row) => row?.id)
    .filter(
      (id): id is string =>
        typeof id === "string" && id.startsWith(SNAPSHOT_PREFIX)
    )
  await Promise.all(ids.map((id) => deleteFromIndexedDB("sync", id)))
}
