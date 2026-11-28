"use client"

import { useEffect, useState } from "react"

/**
 * Only expose a loading state once it has lasted past the short window where
 * a skeleton would read as a flash. Cached or fast local data never shows one.
 */
export function useDelayedLoading(loading: boolean, delay = 200) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!loading) {
      setVisible(false)
      return
    }
    const timer = window.setTimeout(() => setVisible(true), delay)
    return () => window.clearTimeout(timer)
  }, [delay, loading])

  return loading && visible
}
