"use client"

import { createContext, useContext } from "react"

/**
 * What a Smart UI block knows about the message it sits in. `reply` is the
 * person's next message, if there is one: a choice that matches it is shown
 * as the answer given, so a reloaded conversation keeps its selections
 * without storing anything or ever sending them again.
 */
export type SmartUiScope = {
  messageId: string
  reply: string | null
  /** Interactive only on the newest answer, once it has finished. */
  live: boolean
  /** Shown just above follow-up suggestions (e.g. Discover listings), so
   *  they come right after the answer and before what to ask next. */
  beforeFollowups?: React.ReactNode
}

const Scope = createContext<SmartUiScope>({
  messageId: "",
  reply: null,
  live: false,
})

export const SmartUiScopeProvider = Scope.Provider
export const useSmartUiScope = () => useContext(Scope)
