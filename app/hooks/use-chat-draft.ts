import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useCallback, useEffect, useState } from "react"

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

  useEffect(() => {
    setDraftValueState(localStorage.getItem(storageKey) || "")
  }, [storageKey])

  const setDraftValue = useCallback(
    (value: string) => {
      setDraftValueState(value)

      if (typeof window !== "undefined") {
        if (value) {
          localStorage.setItem(storageKey, value)
        } else {
          localStorage.removeItem(storageKey)
        }
      }
    },
    [storageKey]
  )

  const clearDraft = useCallback(() => {
    setDraftValueState("")
    if (typeof window !== "undefined") {
      localStorage.removeItem(storageKey)
    }
  }, [storageKey])

  return {
    draftValue,
    setDraftValue,
    clearDraft,
  }
}
