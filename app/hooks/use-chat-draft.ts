import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { restoreChatDraft } from "@/lib/chat-draft"
import { useCallback, useEffect, useRef, useState } from "react"

export function useChatDraft(chatId: string | null) {
  const { account } = useOrlonAccount()
  // An unsent draft is private: the shared "new chat" slot must not show one
  // person's text to the next account on the same device.
  const owner =
    account.state === "signedIn"
      ? `user-${account.user.username}`
      : "guest"
  const storageKey = chatId ? `chat-draft-${chatId}` : `chat-draft-new:${owner}`

  // Start empty so server and client first renders match; the stored draft
  // is read after mount to avoid hydration mismatches.
  const [draftValue, setDraftValueState] = useState<string>("")
  const dirtyStorageKeyRef = useRef<string | null>(null)

  // Load the persisted draft only while the field is still pristine. If the
  // person already typed (or cleared) before this effect ran — a slow mount,
  // a key switch mid-type — the stored copy must not overwrite their text.
  useEffect(() => {
    let restored: { value: string | null; dirtyStorageKey: string | null }
    try {
      restored = restoreChatDraft(
        localStorage,
        storageKey,
        dirtyStorageKeyRef.current
      )
    } catch {
      restored = { value: "", dirtyStorageKey: null }
    }
    dirtyStorageKeyRef.current = restored.dirtyStorageKey
    if (restored.value !== null) setDraftValueState(restored.value)
  }, [storageKey])

  const setDraftValue = useCallback(
    (value: string) => {
      dirtyStorageKeyRef.current = storageKey
      setDraftValueState(value)

      try {
        if (value) {
          localStorage.setItem(storageKey, value)
        } else {
          localStorage.removeItem(storageKey)
        }
      } catch {
        // Storage full/blocked: the in-memory draft still works.
      }
    },
    [storageKey]
  )

  const clearDraft = useCallback(() => {
    dirtyStorageKeyRef.current = storageKey
    setDraftValueState("")
    try {
      localStorage.removeItem(storageKey)
    } catch {
      // Nothing to clean up if storage is unavailable.
    }
  }, [storageKey])

  return {
    draftValue,
    setDraftValue,
    clearDraft,
  }
}
