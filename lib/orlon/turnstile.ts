"use client"

import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Cloudflare Turnstile on the web sign-up form. The Worker checks the token
 * with siteverify before it creates an account, so this file only mints one:
 * the site key is public, the secret never leaves the server.
 */
export const TURNSTILE_SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
  "0x4AAAAAAG1akuy3m26U-80D"

const SCRIPT_ID = "cf-turnstile-script"

type TurnstileApi = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string
  reset: (widgetId?: string) => void
  remove: (widgetId?: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const LOAD_ERROR = "The human check didn’t load. Refresh and try again."

let loading: Promise<TurnstileApi> | null = null

/** Loads the explicit-render script once per page and reuses it after that. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (typeof window === "undefined") return Promise.reject(new Error(LOAD_ERROR))
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (loading) return loading

  loading = new Promise<TurnstileApi>((resolve, reject) => {
    const ready = () => {
      if (window.turnstile) resolve(window.turnstile)
      else reject(new Error(LOAD_ERROR))
    }
    const failed = () => {
      document.getElementById(SCRIPT_ID)?.remove()
      reject(new Error(LOAD_ERROR))
    }
    const existing = document.getElementById(SCRIPT_ID) as
      | HTMLScriptElement
      | null
    if (existing) {
      existing.addEventListener("load", ready, { once: true })
      existing.addEventListener("error", failed, { once: true })
      return
    }
    const script = document.createElement("script")
    script.id = SCRIPT_ID
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
    script.async = true
    script.defer = true
    script.addEventListener("load", ready, { once: true })
    script.addEventListener("error", failed, { once: true })
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    loading = null
    throw error
  })

  return loading
}

/**
 * Renders one widget while `enabled` and returns its token. Tokens are
 * single-use, so call `reset()` after a rejected submission.
 */
export function useTurnstile(enabled: boolean) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const widgetId = useRef<string | null>(null)
  const [token, setToken] = useState("")
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current || widgetId.current) return
        widgetId.current = turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action: "signup",
          theme: "auto",
          callback: (value: string) => {
            if (!cancelled) setToken(value)
          },
          "expired-callback": () => {
            if (!cancelled) setToken("")
          },
          "error-callback": () => {
            if (!cancelled) {
              setToken("")
              setFailed(true)
            }
          },
        })
        setReady(true)
      })
      .catch(() => {
        if (!cancelled) {
          setReady(false)
          setFailed(true)
        }
      })

    return () => {
      cancelled = true
      const current = widgetId.current
      widgetId.current = null
      setToken("")
      setReady(false)
      if (current && window.turnstile) {
        try {
          window.turnstile.remove(current)
        } catch {
          // The widget is already gone; nothing to clean up.
        }
      }
    }
  }, [enabled, attempt])

  const reset = useCallback(() => {
    setToken("")
    if (widgetId.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetId.current)
      } catch {
        // A removed widget cannot be reset; the next render makes a new one.
      }
    }
  }, [])

  /** Throws the current widget away and renders a fresh one (after a load or check failure). */
  const retry = useCallback(() => {
    setFailed(false)
    setToken("")
    setAttempt((n) => n + 1)
  }, [])

  return { containerRef, token, ready, failed, reset, retry }
}
