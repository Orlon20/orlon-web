import { del, get, set } from "idb-keyval"

/**
 * The unfinished sketch, kept on this device so a refresh, a sign-in or a trip
 * to another page never loses a drawing. One per person: nobody sees another
 * account's sketch on a shared computer.
 */
export type SketchDraft = { png: Blob; paper: string }

const keyOf = (owner: string | null) => `orlon:sketch-draft:${owner ?? "guest"}`

export async function loadDraft(owner: string | null) {
  try {
    const draft = await get<SketchDraft>(keyOf(owner))
    return draft?.png instanceof Blob ? draft : null
  } catch {
    return null
  }
}

export async function saveDraft(owner: string | null, draft: SketchDraft | null) {
  try {
    if (draft) await set(keyOf(owner), draft)
    else await del(keyOf(owner))
  } catch {
    // Private windows can refuse storage; drawing works without a draft.
  }
}
