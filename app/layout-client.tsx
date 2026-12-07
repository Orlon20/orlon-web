"use client"

import { toast } from "@/components/ui/toast"
import { csrfToken, fetchClient } from "@/lib/fetch"
import { installIconMotion } from "@/lib/icon-motion/engine"
import { ANDROID_GOOGLE_VERIFIER_KEY, withResult } from "@/lib/orlon/google"
import { API_ROUTE_CSRF } from "@/lib/routes"
import { installViewport } from "@/lib/viewport"
import { useQuery } from "@tanstack/react-query"
import { useEffect } from "react"

const GOOGLE_RESULT: Record<
  string,
  { title: string; status: "success" | "error" | "info" }
> = {
  ok: { title: "Signed in with Google.", status: "success" },
  mfa: {
    title: "Enter your authenticator code to finish signing in.",
    status: "info",
  },
  "verify-existing": {
    title:
      "That email already has an Orlon account. Sign in with your existing method; Google is not linked automatically.",
    status: "info",
  },
  denied: {
    title:
      "Google sign-in was cancelled or blocked. If Google says the app is unverified, use email and password or contact support.",
    status: "error",
  },
  token: {
    title: "Google didn't confirm the sign-in. Try again.",
    status: "error",
  },
  account: {
    title:
      "Orlon couldn't create an account for that Google profile. Try another Google account.",
    status: "error",
  },
  link: {
    title: "Orlon couldn't link that Google account. Try again.",
    status: "error",
  },
  error: { title: "Google sign-in didn't finish. Try again.", status: "error" },
}

export function LayoutClient() {
  useQuery({
    queryKey: ["csrf-init"],
    queryFn: async () => {
      const response = await fetch(API_ROUTE_CSRF)
      if (!response.ok) throw new Error("CSRF bootstrap failed")
      return true
    },
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: 2,
  })

  // Orlon's animated icons: one delegated listener for the whole app.
  useEffect(() => installIconMotion(), [])
  useEffect(() => installViewport(), [])

  useEffect(() => {
    if (!/\bOrlonAndroid\//.test(navigator.userAgent)) return
    let exchanging = false

    const completeAndroidSignIn = async (event: Event) => {
      const code = (event as CustomEvent<{ code?: string }>).detail?.code
      if (exchanging || typeof code !== "string" || !/^[a-f0-9]{32}$/.test(code)) return
      exchanging = true
      try {
        const verifier = sessionStorage.getItem(ANDROID_GOOGLE_VERIFIER_KEY)
        if (!verifier) {
          toast({ title: "Google sign-in expired. Try again.", status: "error" })
          return
        }
        sessionStorage.removeItem(ANDROID_GOOGLE_VERIFIER_KEY)
        if (!csrfToken()) await fetch(API_ROUTE_CSRF)

        const response = await fetchClient("/api/orlon/account/google/exchange", {
          method: "POST",
          body: JSON.stringify({ code, verifier }),
        })
        const data = await response.json().catch(() => null)
        if (!response.ok || (data?.result !== "ok" && data?.result !== "mfa")) {
          throw new Error(data?.error || GOOGLE_RESULT.error.title)
        }
        window.location.replace(withResult(location.pathname + location.search, data.result))
      } catch (error) {
        toast({
          title: error instanceof Error ? error.message : GOOGLE_RESULT.error.title,
          status: "error",
        })
      } finally {
        exchanging = false
      }
    }
    window.addEventListener("orlon-android-auth", completeAndroidSignIn)
    return () => window.removeEventListener("orlon-android-auth", completeAndroidSignIn)
  }, [])

  // Back from Google: say how it went once, then tidy the address.
  useEffect(() => {
    const url = new URL(location.href)
    const result = url.searchParams.get("googleSignIn")
    if (!result) return
    url.searchParams.delete("googleSignIn")
    history.replaceState(
      history.state,
      "",
      url.pathname + url.search + url.hash
    )
    const message = GOOGLE_RESULT[result] ?? GOOGLE_RESULT.error
    toast({ title: message.title, status: message.status })
  }, [])

  return null
}
