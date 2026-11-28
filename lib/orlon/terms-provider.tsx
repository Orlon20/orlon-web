"use client"

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { writeTermsAcceptance } from "./terms"

type TermsContextValue = {
  accepted: boolean
  /** Record the current terms. False when the browser refused the cookie. */
  acceptTerms: () => boolean
}

const TermsContext = createContext<TermsContextValue | null>(null)

/**
 * Acceptance is resolved on the server from the terms cookie so the first
 * paint already knows the answer. A send records it synchronously through
 * this provider, which lets the composer switch in the same render as the
 * first message instead of a frame later.
 */
export function TermsProvider({
  initialAccepted,
  children,
}: {
  initialAccepted: boolean
  children: ReactNode
}) {
  const [accepted, setAccepted] = useState(initialAccepted)

  const acceptTerms = useCallback(() => {
    const recorded = writeTermsAcceptance()
    if (recorded) setAccepted(true)
    return recorded
  }, [])

  const value = useMemo(
    () => ({ accepted, acceptTerms }),
    [accepted, acceptTerms]
  )

  return <TermsContext.Provider value={value}>{children}</TermsContext.Provider>
}

export function useTermsAcceptance() {
  const context = useContext(TermsContext)
  if (!context) {
    throw new Error("useTermsAcceptance must be used within TermsProvider")
  }
  return context
}
