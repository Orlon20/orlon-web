"use client"

import type { ConnectedAppSummary, IntegrationApp } from "@/lib/integrations/composio"
import { fetchClient } from "@/lib/fetch"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect } from "react"

export type IntegrationsDirectoryResponse = {
  configured: boolean
  apps: IntegrationApp[]
  connected: ConnectedAppSummary[]
  disabledSlugs: string[]
  nextCursor: string | null
}

async function parseErrorMessage(response: Response, fallback: string) {
  const payload = await response.json().catch(() => null)
  return typeof payload?.error === "string" && payload.error ? payload.error : fallback
}

export function openAppsSettings() {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent("orlon:open-settings", { detail: { tab: "apps" } }))
}

/** Reserve the window in the original click, before the network request. */
export function reserveConnectWindow() {
  if (typeof window === "undefined") return
  const width = 560
  const height = 720
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2))
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2))

  return window.open(
    "about:blank",
    "_blank",
    `popup=yes,width=${width},height=${height},left=${left},top=${top}`
  )
}

export function openConnectWindow(url: string, onSettled?: () => void, reserved?: Window | null) {
  if (typeof window === "undefined") return
  const destination = new URL(url)
  if (destination.protocol !== "https:") throw new Error("Invalid app authorization link.")
  const popup = reserved === undefined ? reserveConnectWindow() : reserved
  if (!popup || popup.closed) {
    window.location.assign(destination.href)
    return
  }
  popup.opener = null
  popup.location.replace(destination.href)

  let finished = false
  const finish = () => {
    if (finished) return
    finished = true
    window.clearInterval(pollTimer)
    window.clearTimeout(timeout)
    window.removeEventListener("focus", onFocus)
    onSettled?.()
  }

  const onFocus = () => {
    if (popup.closed) finish()
  }

  window.addEventListener("focus", onFocus)
  const pollTimer = window.setInterval(onFocus, 600)
  const timeout = window.setTimeout(finish, 5 * 60_000)
}

export function useIntegrationDirectory(search = "", enabled = true) {
  const { account } = useOrlonAccount()
  const username = account.state === "signedIn" ? account.user.username : null
  const trimmedSearch = search.trim()
  return useInfiniteQuery({
    queryKey: ["orlon-integrations", username, trimmedSearch],
    enabled: enabled && Boolean(username),
    staleTime: 30_000,
    retry: false,
    initialPageParam: null as string | null,
    getNextPageParam: (last: IntegrationsDirectoryResponse, _pages, _lastParam, params) =>
      last.nextCursor && !params.includes(last.nextCursor) ? last.nextCursor : undefined,
    select: ({ pages }) => ({
      ...pages[0],
      apps: [...new Map(pages.flatMap((page) => page.apps.map((app) => [app.slug, app] as const))).values()],
    }),
    queryFn: async ({ signal, pageParam }): Promise<IntegrationsDirectoryResponse> => {
      const qs = new URLSearchParams()
      if (trimmedSearch) qs.set("q", trimmedSearch)
      if (pageParam) qs.set("cursor", pageParam)
      const url = qs.size ? `/api/integrations?${qs.toString()}` : "/api/integrations"
      const response = await fetch(url, { signal })
      if (!response.ok) {
        throw new Error(await parseErrorMessage(response, "Apps are unavailable right now."))
      }
      return response.json()
    },
  })
}

export function useIntegrations() {
  const { account } = useOrlonAccount()
  const signedIn = account.state === "signedIn"
  const queryClient = useQueryClient()
  const query = useIntegrationDirectory()

  const invalidateAll = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["orlon-integrations"] })
  }, [queryClient])

  useEffect(() => {
    if (!signedIn || typeof window === "undefined") return

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (event.data && typeof event.data === "object" && event.data.type === "orlon:integration-connected") {
        void invalidateAll()
      }
    }

    let channel: BroadcastChannel | null = null
    try {
      channel = new BroadcastChannel("orlon-integrations")
      channel.onmessage = () => void invalidateAll()
    } catch {
      // Ignore BroadcastChannel unavailability.
    }

    window.addEventListener("message", onMessage)
    return () => {
      window.removeEventListener("message", onMessage)
      channel?.close()
    }
  }, [signedIn, invalidateAll])

  const connect = useMutation({
    mutationFn: async (toolkit: string) => {
      const response = await fetchClient("/api/integrations/connect", {
        method: "POST",
        body: JSON.stringify({ toolkit }),
      })
      if (!response.ok) {
        throw new Error(await parseErrorMessage(response, "Could not start app connection."))
      }
      return response.json() as Promise<{ redirectUrl: string; connectedAccountId: string | null }>
    },
  })

  const toggle = useMutation({
    mutationFn: async ({ slug, enabled }: { slug: string; enabled: boolean }) => {
      const response = await fetchClient("/api/integrations", {
        method: "PATCH",
        body: JSON.stringify({ slug, enabled }),
      })
      if (!response.ok) {
        throw new Error(await parseErrorMessage(response, "Could not update app setting."))
      }
      return response.json()
    },
    onSuccess: invalidateAll,
  })

  const disconnect = useMutation({
    mutationFn: async (connectedAccountId: string) => {
      const response = await fetchClient("/api/integrations/disconnect", {
        method: "POST",
        body: JSON.stringify({ connectedAccountId }),
      })
      if (!response.ok) {
        throw new Error(await parseErrorMessage(response, "Could not disconnect app."))
      }
      return response.json()
    },
    onSuccess: invalidateAll,
  })

  return {
    signedIn,
    query,
    connect,
    toggle,
    disconnect,
    refresh: invalidateAll,
  }
}
