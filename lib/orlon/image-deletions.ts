import { createHash } from "node:crypto"
import { d1, d1Mutate, d1Read } from "@/lib/server/d1"

const KEY = "image-deletions"
const LIMIT = 240

type Store = { owners: Record<string, string[]> }

const memory: Store = { owners: {} }

function ownerOf(token: string | null, device: string) {
  const value = token || `device:${device}`
  return createHash("sha256").update(value).digest("hex")
}

async function read(): Promise<Store> {
  const db = await d1()
  if (!db) return memory
  const row = await d1Read<Store>(KEY)
  return row?.value && row.value.owners ? row.value : { owners: {} }
}

/** Image ids this browser/account has removed from its own library. */
export async function hiddenImageIds(
  token: string | null,
  device: string
): Promise<Set<string>> {
  const owner = ownerOf(token, device)
  const store = await read()
  return new Set(store.owners[owner] ?? [])
}

export async function hideImage(
  token: string | null,
  device: string,
  id: string
) {
  const owner = ownerOf(token, device)
  const db = await d1()
  if (!db) {
    const list = new Set(memory.owners[owner] ?? [])
    list.add(id)
    memory.owners[owner] = [...list].slice(-LIMIT)
    return
  }
  await d1Mutate<Store, void>(KEY, { owners: {} }, (store) => {
    const list = new Set(store.owners[owner] ?? [])
    list.add(id)
    return {
      value: {
        owners: { ...store.owners, [owner]: [...list].slice(-LIMIT) },
      },
      result: undefined,
    }
  })
}
