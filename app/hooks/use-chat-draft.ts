import { activeOwner, ownerKey } from "@/lib/chat-store/account-vault"
import { readFromIndexedDB } from "@/lib/chat-store/persist"
import type { Chats } from "@/lib/chat-store/types"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"

export function useChatDraft(chatId: string | null, canRestoreChat: boolean, prompt: string | null) {
  const { account } = useOrlonAccount()
  const username = account.state === "signedIn" || account.state === "pending"
    ? account.user.username
    : null
  const owner = account.state === "unsure" ? null : ownerKey(username)
  const storageKey = owner === null ? null : chatId
    ? `orlon-chat-draft:${JSON.stringify([owner, chatId])}`
    : `chat-draft-new:${username ? `user-${username}` : "guest"}`
  const unresolvedScope = `unresolved:${chatId ?? ""}`
  const scope = storageKey ?? unresolvedScope
  const currentScope = useRef(scope)
  const firstAccountUnresolved = useRef(owner === null)
  const drafts = useRef(new Map<string, string>())
  const [visible, setVisible] = useState<{ scope: string; value: string } | null>(null)

  useLayoutEffect(() => {
    currentScope.current = scope
  }, [scope])

  useEffect(() => {
    let alive = true
    const restore = async () => {
      let value = drafts.current.get(scope)
      if (storageKey) {
        const early = firstAccountUnresolved.current ? drafts.current.get(unresolvedScope) : undefined
        firstAccountUnresolved.current = false
        drafts.current.delete(unresolvedScope)
        try {
          value ??= localStorage.getItem(storageKey) ?? undefined
          if (value === undefined && early === undefined && chatId && canRestoreChat) {
            const legacyKey = `chat-draft-${chatId}`
            const legacy = localStorage.getItem(legacyKey)
            if (legacy !== null) {
              // Older drafts had no owner. Adopt one only after this account
              // has the chat in its active local history.
              const cached = await activeOwner() === owner
                ? await readFromIndexedDB<Chats>("chats", chatId)
                : null
              const canAdopt = cached && await activeOwner() === owner
              if (!alive || drafts.current.has(scope)) return
              value = localStorage.getItem(storageKey) ?? undefined
              if (value === undefined && canAdopt) {
                value = legacy
                localStorage.setItem(storageKey, legacy)
                localStorage.removeItem(legacyKey)
              }
            }
          }
          if (early !== undefined) {
            value = early && value ? `${early}\n\n${value}` : early
            if (value || chatId) localStorage.setItem(storageKey, value)
            else localStorage.removeItem(storageKey)
          }
        } catch {
          // If storage is blocked, keep whatever we have in memory.
          value ??= early
        }
      }
      if (value !== undefined) drafts.current.set(scope, value)
      if (alive) setVisible({ scope, value: value ?? prompt ?? "" })
    }
    void restore()
    return () => { alive = false }
  }, [canRestoreChat, chatId, owner, prompt, scope, storageKey, unresolvedScope])

  const setDraftValue = useCallback((value: string) => {
    drafts.current.set(scope, value)
    if (currentScope.current === scope) setVisible({ scope, value })
    if (!storageKey) return
    try {
      // A cleared saved-chat draft masks any unmigrated legacy copy.
      if (value || chatId) localStorage.setItem(storageKey, value)
      else localStorage.removeItem(storageKey)
    } catch {
      // The composer still works with its in-memory draft.
    }
  }, [chatId, scope, storageKey])

  const clearSentDraft = useCallback((sent: string) => {
    if ((drafts.current.get(scope) ?? prompt ?? "") !== sent) return
    drafts.current.set(scope, "")
    setVisible((current) => current?.scope === scope ? { scope, value: "" } : current)
    if (!storageKey) return
    try {
      // A second tab may have written a fresh draft during the upload.
      if (localStorage.getItem(storageKey) === sent) {
        if (chatId) localStorage.setItem(storageKey, "")
        else localStorage.removeItem(storageKey)
      }
    } catch {
      // The visible draft is already cleared.
    }
  }, [chatId, prompt, scope, storageKey])

  return {
    draftValue: visible?.scope === scope ? visible.value : "",
    setDraftValue,
    clearSentDraft,
  }
}
