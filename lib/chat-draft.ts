export type ChatDraftStorage = Pick<Storage, "getItem">

/**
 * Returns null when the current key is already dirty: its in-memory text is
 * newer than storage. A changed key can safely load its own saved draft.
 */
export function restoreChatDraft(
  storage: ChatDraftStorage,
  storageKey: string,
  dirtyStorageKey: string | null
): { value: string | null; dirtyStorageKey: string | null } {
  if (dirtyStorageKey === storageKey) {
    return { value: null, dirtyStorageKey }
  }

  try {
    return { value: storage.getItem(storageKey) || "", dirtyStorageKey: null }
  } catch {
    return { value: "", dirtyStorageKey: null }
  }
}
