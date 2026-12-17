import {
  createStore,
  clear,
  del,
  get,
  values,
  setMany,
  update,
} from "idb-keyval"
import type { Chats } from "./types"

let dbInitPromise: Promise<void> | null = null
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const stores: Record<string, any> = {}

const isClient = typeof window !== "undefined"
const DB_NAME = "zola-db"
const DB_VERSION = 3

let storesReady = false
let storesFailed = false
let storesReadyResolve: () => void = () => {}
let storesReadyReject: (error: unknown) => void = () => {}
const storesReadyPromise = new Promise<void>((resolve, reject) => {
  storesReadyResolve = resolve
  storesReadyReject = reject
})
// Failures are surfaced by ensureDbReady(); this keeps an unhandled-rejection
// warning out of the console when nobody is awaiting readiness yet.
storesReadyPromise.catch(() => {})

function markStoresFailed(error: unknown) {
  if (storesFailed || storesReady) return
  storesFailed = true
  storesReadyReject(error)
}

function initDatabase() {
  if (!isClient) return Promise.resolve()

  return new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains("chats")) db.createObjectStore("chats")
      if (!db.objectStoreNames.contains("messages"))
        db.createObjectStore("messages")
      if (!db.objectStoreNames.contains("sync")) db.createObjectStore("sync")
      if (!db.objectStoreNames.contains("vault")) db.createObjectStore("vault")
    }

    request.onsuccess = () => {
      request.result.close()
      resolve()
    }

    request.onerror = () => {
      reject(request.error)
    }

    request.onblocked = () => {
      // Another tab holds an older connection open. Fail fast instead of
      // hanging every store call forever; a reload reopens cleanly.
      console.warn("Local chat storage open is blocked by another tab.")
      reject(new Error("Local chat storage is blocked by another tab."))
    }
  })
}

if (isClient) {
  const checkRequest = indexedDB.open(DB_NAME)

  checkRequest.onsuccess = () => {
    const db = checkRequest.result
    if (db.version > DB_VERSION) {
      // A rollback to an older build: do not wipe chats/vaults wholesale.
      // Opening at the current version fails, but the data stays put and
      // stores simply never become ready (surfaced via ensureDbReady).
      console.warn(
        "Local chat storage is at a newer version; keeping data untouched."
      )
      db.close()
      markStoresFailed(
        new Error("Local chat storage was created by a newer version.")
      )
    } else {
      db.close()
      initDatabaseAndStores()
    }
  }

  checkRequest.onerror = () => {
    initDatabaseAndStores()
  }
}

function initDatabaseAndStores(): void {
  dbInitPromise = initDatabase()

  dbInitPromise
    .then(() => {
      const openRequest = indexedDB.open(DB_NAME)

      openRequest.onsuccess = () => {
        const objectStores = Array.from(openRequest.result.objectStoreNames)

        if (objectStores.length === 0) {
          openRequest.result.close()

          // Delete and recreate the database to force onupgradeneeded
          const deleteRequest = indexedDB.deleteDatabase(DB_NAME)
          deleteRequest.onsuccess = () => {
            dbInitPromise = initDatabase() // Reinitialize with proper stores
            dbInitPromise.then(() => {
              // Try opening again to create stores
              const reopenRequest = indexedDB.open(DB_NAME)
              reopenRequest.onsuccess = () => {
                const newObjectStores = Array.from(
                  reopenRequest.result.objectStoreNames
                )

                if (newObjectStores.includes("chats"))
                  stores.chats = createStore(DB_NAME, "chats")
                if (newObjectStores.includes("messages"))
                  stores.messages = createStore(DB_NAME, "messages")
                if (newObjectStores.includes("sync"))
                  stores.sync = createStore(DB_NAME, "sync")
                if (newObjectStores.includes("vault"))
                  stores.vault = createStore(DB_NAME, "vault")

                storesReady = true
                storesReadyResolve()
                reopenRequest.result.close()
              }

              reopenRequest.onerror = (event) => {
                console.error(
                  "Failed to reopen database after recreation:",
                  event
                )
                markStoresFailed(event)
              }
            })
          }

          return // Skip the rest of this function
        }

        // Continue with existing logic for when stores are found
        if (objectStores.includes("chats"))
          stores.chats = createStore(DB_NAME, "chats")
        if (objectStores.includes("messages"))
          stores.messages = createStore(DB_NAME, "messages")
        if (objectStores.includes("sync"))
          stores.sync = createStore(DB_NAME, "sync")
        if (objectStores.includes("vault"))
          stores.vault = createStore(DB_NAME, "vault")

        storesReady = true
        storesReadyResolve()
        openRequest.result.close()
      }

      openRequest.onerror = (event) => {
        console.error("Failed to open database for store creation:", event)
        markStoresFailed(event)
      }
    })
    .catch((error) => {
      console.error("Database initialization failed:", error)
      markStoresFailed(error)
    })
}

export async function ensureDbReady() {
  if (!isClient) {
    console.warn("ensureDbReady: not client")
    return
  }
  if (dbInitPromise) await dbInitPromise
  if (storesFailed)
    throw new Error("Local chat storage failed to initialise.")
  if (!storesReady) await storesReadyPromise
}

export async function readFromIndexedDBStrict<T>(
  table: "chats" | "messages" | "sync" | "vault",
  key?: string
): Promise<T | T[]> {
  await ensureDbReady()
  const store = stores[table]
  if (!store) throw new Error("Browser storage is not ready.")
  if (key !== undefined) return (await get<T>(key, store)) as T
  // One transaction: rows cannot disappear between listing and reading keys.
  return values<T>(store)
}

export async function readFromIndexedDB<T>(
  table: "chats" | "messages" | "sync" | "vault",
  key?: string
): Promise<T | T[]> {
  if (!isClient) {
    console.warn("readFromIndexedDB: not client")
    return key ? (null as T) : []
  }

  try {
    // Inside the try so an init failure degrades to "empty" instead of an
    // unhandled rejection that leaves every provider stuck loading.
    return await readFromIndexedDBStrict<T>(table, key)
  } catch (error) {
    console.warn(`readFromIndexedDB failed (${table}):`, error)
    return key ? (null as T) : []
  }
}

export async function writeToIndexedDB<T extends { id: string | number }>(
  table: "chats" | "messages" | "sync" | "vault",
  data: T | T[]
): Promise<void> {
  if (!isClient) {
    console.warn("writeToIndexedDB: not client")
    return
  }
  // Strict by default: chats, messages, and projects must not silently lose
  // a write to a quota/blocked error — callers roll back or toast instead.
  // Only genuinely best-effort callers use writeToIndexedDBLenient.
  try {
    await writeToIndexedDBStrict(table, data)
  } catch (error) {
    console.warn(`writeToIndexedDB failed (${table}):`, error)
    throw error
  }
}

/** Best-effort write for caches/snapshots whose loss costs nothing. */
export async function writeToIndexedDBLenient<
  T extends { id: string | number },
>(table: "chats" | "messages" | "sync" | "vault", data: T | T[]): Promise<void> {
  try {
    await writeToIndexedDBStrict(table, data)
  } catch (error) {
    console.warn(`writeToIndexedDBLenient failed (${table}):`, error)
  }
}

export async function deleteFromIndexedDB(
  table: "chats" | "messages" | "sync" | "vault",
  key?: string
): Promise<void> {
  if (!isClient) {
    console.warn("deleteFromIndexedDB: not client")
    return
  }

  try {
    await deleteFromIndexedDBStrict(table, key)
  } catch (error) {
    console.error(`Error deleting from IndexedDB store '${table}':`, error)
  }
}

/** Vault transitions must stop if cleanup fails; a partial switch may expose
 * the previous owner's history to the next account. */
export async function deleteFromIndexedDBStrict(
  table: "chats" | "messages" | "sync" | "vault",
  key?: string
) {
  await ensureDbReady()
  const store = stores[table]
  if (!store) throw new Error("Browser storage is not ready.")
  if (key === undefined) await clear(store)
  else await del(key, store)
}

/** Write that must succeed; throws so callers can roll back or tell the user. */
export async function writeToIndexedDBStrict<T extends { id: string | number }>(
  table: "chats" | "messages" | "sync" | "vault",
  data: T | T[]
): Promise<void> {
  await ensureDbReady()
  if (!isClient) throw new Error("Browser storage is not available.")
  const store = stores[table]
  if (!store) throw new Error("Browser storage is not ready.")
  const entries: [IDBValidKey, T][] = Array.isArray(data)
    ? data.map((item) => [item.id, item])
    : [[data.id, data]]
  await setMany(entries, store)
}

/** Change one existing chat without writing an old snapshot over other edits. */
export async function patchCachedChat(
  id: string,
  patch: Partial<Pick<Chats, "model" | "pinned" | "pinned_at">>
) {
  await ensureDbReady()
  const store = stores.chats
  if (!store) throw new Error("Browser storage is not ready.")
  await update<Chats>(
    id,
    (chat) => {
      if (!chat) throw new Error("This chat is no longer on this device.")
      return { ...chat, ...patch }
    },
    store
  )
}

async function updateLocalStores(tables: string[], change: (tx: IDBTransaction) => void) {
  await ensureDbReady()
  await new Promise<void>((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, DB_VERSION)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction(tables, "readwrite")
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error ?? new Error("Local storage operation interrupted."))
        change(tx)
      } catch (error) {
        reject(error)
      } finally {
        db.close()
      }
    }
  })
}

/** Remove just the confirmed rows. Preserve chats created during the request. */
export async function removeLocalChats(ids: string[], owner: string) {
  await updateLocalStores(["chats", "messages", "sync"], (tx) => {
    const active = tx.objectStore("sync").get("active-owner")
    active.onsuccess = () => {
      if (active.result && active.result.owner !== owner) {
        tx.abort()
        return
      }
      for (const id of ids) {
        tx.objectStore("messages").delete(id)
        tx.objectStore("chats").delete(id)
      }
    }
  })
}

/** The server has confirmed account deletion. Drop just that account's vault.
 * Clear live data only if another tab hasn't already switched accounts. */
export async function eraseDeletedAccount(owner: string) {
  await updateLocalStores(["chats", "messages", "sync", "vault"], (tx) => {
    tx.objectStore("vault").delete(owner)
    const sync = tx.objectStore("sync")
    const active = sync.get("active-owner")
    active.onsuccess = () => {
      if (active.result && active.result.owner !== owner) return
      tx.objectStore("messages").clear()
      tx.objectStore("chats").clear()
      sync.delete("local-projects")
      const prefix = "snapshot:"
      sync.delete(IDBKeyRange.bound(prefix, prefix + "\uffff"))
      sync.put({ id: "active-owner", owner: "guest" }, "active-owner")
    }
  })
}

/** Clear the live chat copy, keeping account vaults and the active-owner key. */
export async function clearChatStores() {
  if (!isClient) return
  await ensureDbReady()
  await deleteFromIndexedDBStrict("messages")
  await deleteFromIndexedDBStrict("chats")
  // Saved list snapshots are part of the live copy too. Imported lazily
  // because query-snapshot reads and writes through this module.
  const { clearSnapshots } = await import("@/lib/query-snapshot")
  await clearSnapshots()
}

export async function clearAllIndexedDBStores() {
  if (!isClient) {
    console.warn("clearAllIndexedDBStores: not client")
    return
  }

  await ensureDbReady()
  await deleteFromIndexedDB("chats")
  await deleteFromIndexedDB("messages")
  await deleteFromIndexedDB("sync")
  await deleteFromIndexedDB("vault")
}
