"use client"

import {
  createContext,
  createElement,
  useContext,
  useLayoutEffect,
  type ReactNode,
} from "react"

const DevicePrefsContext = createContext<Record<string, string>>({})

export function DevicePreferencesProvider({
  initial,
  children,
}: {
  initial: Record<string, string>
  children: ReactNode
}) {
  useLayoutEffect(() => {
    delete document.documentElement.dataset.oruPending
  }, [])

  return createElement(
    DevicePrefsContext.Provider,
    { value: initial },
    children
  )
}

export function useDevicePrefsInitial(): Record<string, string> {
  return useContext(DevicePrefsContext)
}
