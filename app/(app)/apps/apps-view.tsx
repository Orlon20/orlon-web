"use client"

import { AppLogo } from "@/app/components/integrations/app-logo"
import {
  OrlonAuthDialog,
  type AuthMode,
} from "@/app/components/layout/account/orlon-auth-dialog"
import {
  EMPTY_PAGE,
  EMPTY_PRIMARY,
  EMPTY_SECONDARY,
  EmptyState,
} from "@/app/components/layout/empty-state"
import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { WorkspacePage } from "@/app/components/layout/workspace-page"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { SearchField } from "@/components/ui/search-field"
import { SquishSwitch } from "@/components/ui/squish-switch"
import { toast } from "@/components/ui/toast"
import {
  openConnectWindow,
  reserveConnectWindow,
  useIntegrationDirectory,
  useIntegrations,
} from "@/lib/integrations/use-integrations"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { cn } from "@/lib/utils"
import {
  ArrowUpRight,
  Blocks,
  Check,
  Loader2,
  LogIn,
  RefreshCw,
  SquarePen,
  Unplug,
} from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

const APP_CARD = "flex min-w-0 flex-col gap-3 px-4 py-3 sm:px-5"
const APP_LIST = "divide-border/60 border-border/70 bg-card divide-y rounded-2xl border"

export function AppsView() {
  const { isInitializing } = useOrlonAccount()
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const [searchInput, setSearchInput] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [connectingSlug, setConnectingSlug] = useState<string | null>(null)
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 220)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const { signedIn, query, connect, toggle, disconnect, refresh } = useIntegrations()
  const search = useIntegrationDirectory(debouncedSearch, Boolean(debouncedSearch) && !!query.data?.configured)
  const results = debouncedSearch ? search : query

  const showSkeleton = useDelayedLoading(
    isInitializing || (signedIn && query.isPending)
  )

  if (!isInitializing && !signedIn) {
    return (
      <div className={EMPTY_PAGE}>
        <EmptyState
          icon={<Blocks strokeWidth={1.8} />}
          title="Apps"
          description="Connect tools like Gmail, Google Calendar, and GitHub to use them in chat. You choose which apps Orlon can access."
        >
          <button
            type="button"
            className={EMPTY_PRIMARY}
            onClick={() => setAuthMode("login")}
          >
            <LogIn className="size-4 shrink-0" strokeWidth={1.8} />
            Sign in to connect
          </button>
          <Link href="/" className={EMPTY_SECONDARY}>
            <SquarePen className="size-4 shrink-0" strokeWidth={1.8} />
            Back to chat
          </Link>
        </EmptyState>
        <OrlonAuthDialog
          open={authMode !== null}
          onOpenChange={(open) => !open && setAuthMode(null)}
          initialMode={authMode ?? "login"}
        />
      </div>
    )
  }

  if (isInitializing || (signedIn && query.isPending)) {
    return (
      <div className={EMPTY_PAGE} aria-busy="true">
        {showSkeleton && (
          <div className="grid w-full max-w-[960px] gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div
                key={i}
                className="bg-card border-border/40 skeleton-in h-[132px] rounded-xl border"
              />
            ))}
          </div>
        )}
      </div>
    )
  }

  if (query.isError && !query.data) {
    return (
      <div className={EMPTY_PAGE}>
        <EmptyState
          icon={<Blocks strokeWidth={1.8} />}
          title="Couldn't load apps"
          description="The app directory is temporarily unavailable. Try again or return to chat."
        >
          <button
            type="button"
            className={EMPTY_PRIMARY}
            onClick={() => void query.refetch()}
          >
            <RefreshCw className="size-4 shrink-0" strokeWidth={1.8} />
            Try again
          </button>
        </EmptyState>
      </div>
    )
  }

  const data = query.data
  if (!data?.configured) {
    return (
      <div className={EMPTY_PAGE}>
        <EmptyState
          icon={<Blocks strokeWidth={1.8} />}
          title="Apps unavailable"
          description="App connections haven’t been set up for this workspace. You can still use chat."
        >
          <Link href="/" className={EMPTY_SECONDARY}>
            <SquarePen className="size-4 shrink-0" strokeWidth={1.8} />
            Back to chat
          </Link>
        </EmptyState>
      </div>
    )
  }

  const connected = data.connected
  const connectedSlugs = new Set(connected.map((app) => app.toolkitSlug))
  const available = results.data?.apps.filter((app) => !app.connected && !connectedSlugs.has(app.slug)) ?? []
  const searching = searchInput.trim() !== debouncedSearch || results.isPending
  const activeCount = connected.filter((item) => item.enabled).length

  const handleConnect = async (slug: string, name: string) => {
    const popup = reserveConnectWindow()
    setConnectingSlug(slug)
    try {
      const { redirectUrl } = await connect.mutateAsync(slug)
      openConnectWindow(redirectUrl, () => {
        void refresh()
      }, popup)
      if (popup && !popup.closed) {
        toast({
          title: `Finish connecting ${name}`,
          description: "Complete authorization in the new window, then return to Apps.",
          status: "info",
        })
      }
    } catch {
      popup?.close()
      toast({
        title: `Couldn't connect ${name}`,
        description: "Authorization couldn't start. Try again.",
        status: "error",
      })
    } finally {
      setConnectingSlug(null)
    }
  }

  const handleDisconnect = async (id: string, name: string) => {
    setDisconnectingId(id)
    try {
      await disconnect.mutateAsync(id)
      toast({ title: `Disconnected ${name}`, status: "success" })
    } catch (error) {
      toast({
        title: `Couldn't disconnect ${name}`,
        description: error instanceof Error ? error.message : "Try again.",
        status: "error",
      })
    } finally {
      setDisconnectingId((cur) => (cur === id ? null : cur))
    }
  }

  return (
    <WorkspacePage narrow>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2.5 sm:justify-start">
            <div className="flex items-center gap-2.5">
              <h1 className="text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
                Apps
              </h1>
            </div>
            <div className="flex items-center gap-1.5 sm:hidden">
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Refresh apps"
                className="size-9 rounded-full pointer-coarse:size-11"
                onClick={() => void refresh()}
                disabled={query.isFetching}
              >
                <RefreshCw
                  className={cn("size-3.5", query.isFetching && "animate-spin")}
                />
              </Button>
              <Link href="/" className={cn(EMPTY_PRIMARY, "min-h-9 px-3.5 text-xs pointer-coarse:min-h-11")}>
                <SquarePen className="size-3.5 shrink-0" strokeWidth={1.8} />
                {activeCount ? "Open chat" : "Back to chat"}
              </Link>
            </div>
          </div>
          <p className="text-muted-foreground mt-1 text-[0.875rem] leading-5">
            Connect your tools and choose which ones Orlon can use in chat.
          </p>
        </div>

        <div className="hidden items-center gap-2 sm:flex">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-9 rounded-full px-3.5 text-xs font-medium pointer-coarse:min-h-11"
            onClick={() => void refresh()}
            disabled={query.isFetching}
          >
            <RefreshCw
              className={cn("mr-1.5 size-3.5", query.isFetching && "animate-spin")}
            />
            Refresh
          </Button>
          <Link href="/" className={cn(EMPTY_PRIMARY, "min-h-9 px-3.5 text-xs pointer-coarse:min-h-11")}>
            <SquarePen className="size-3.5 shrink-0" strokeWidth={1.8} />
            {activeCount ? "Open chat" : "Back to chat"}
          </Link>
        </div>
      </div>

      {query.isRefetchError && !query.isFetchNextPageError && (
        <p role="status" className="border-border/70 text-muted-foreground mt-5 rounded-xl border px-4 py-3 text-sm">
          Couldn’t refresh apps. Showing the last loaded connections.
        </p>
      )}

      <section aria-labelledby="connected-apps-heading" className="mt-8 sm:mt-10">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="connected-apps-heading" className="text-lg font-semibold tracking-tight">Your connections</h2>
          {connected.length > 0 && <span className="text-muted-foreground text-xs tabular-nums">{activeCount} of {connected.length} available in chat</span>}
        </div>
        {connected.length === 0 ? (
          <div className="border-border/70 flex items-center gap-3 rounded-2xl border px-4 py-4 sm:px-5">
            <span className="bg-muted text-muted-foreground grid size-10 shrink-0 place-items-center rounded-xl"><Blocks aria-hidden="true" className="size-5" strokeWidth={1.6} /></span>
            <div>
              <p className="text-sm font-medium">No apps connected</p>
              <p className="text-muted-foreground mt-0.5 text-sm">Choose an app below to get started.</p>
            </div>
          </div>
        ) : (
          <ul className={APP_LIST}>
            {connected.map((item) => (
              <li
                key={item.id}
                className={cn(APP_CARD, "sm:flex-row sm:items-center sm:justify-between")}
              >
                <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <AppLogo name={item.name} logo={item.logo} size="lg" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{item.name}</p>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                            item.enabled
                              ? "bg-success/12 text-success"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {item.enabled && (
                            <Check className="size-3" strokeWidth={2.2} />
                          )}
                          {item.enabled ? "Active in chat" : "Paused"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <SquishSwitch
                    checked={item.enabled}
                    disabled={toggle.isPending}
                    ariaLabel={`Enable ${item.name} in chat`}
                    onChange={(enabled) =>
                      toggle.mutate({ slug: item.toolkitSlug, enabled }, {
                        onError: () => toast({ title: `Couldn’t update ${item.name}`, description: "Try again in a moment.", status: "error" }),
                      })
                    }
                  />
                </div>

                <div className="flex items-center justify-end">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={disconnectingId === item.id}
                        aria-label={`Disconnect ${item.name}`}
                        className="text-muted-foreground hover:text-destructive min-h-7 rounded-lg px-2 text-xs pointer-coarse:min-h-11 pointer-coarse:px-3"
                      >
                        {disconnectingId === item.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <>
                            <Unplug className="mr-1 size-3" />
                            Disconnect
                          </>
                        )}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Disconnect {item.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Orlon will no longer see or run actions in your {item.name} account until you connect it again.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => void handleDisconnect(item.id, item.name)}
                        >
                          Disconnect
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="discover-apps-heading" className="mt-9 sm:mt-11">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="discover-apps-heading" className="text-lg font-semibold tracking-tight">Browse apps</h2>
          </div>
          <SearchField label="Search apps" value={searchInput} onChange={setSearchInput} className="w-full sm:w-72" />
        </div>

        {searching ? (
          <p role="status" className="text-muted-foreground py-8 text-center text-sm">Searching apps…</p>
        ) : results.isError && !results.data ? (
          <div className="border-border/60 rounded-xl border p-6 text-center">
            <p role="status" className="text-muted-foreground text-sm">Couldn’t load search results.</p>
            <button className={cn(EMPTY_SECONDARY, "mt-3")} onClick={() => void results.refetch()}>Try again</button>
          </div>
        ) : available.length === 0 && !results.hasNextPage ? (
          <div className="bg-card border-border/60 rounded-xl border px-4 py-10 text-center">
            <p role="status" className="text-muted-foreground text-sm wrap-anywhere">
              {debouncedSearch
                ? `No matching apps found for “${debouncedSearch}”.`
                 : "There are no other apps available to connect."}
            </p>
          </div>
        ) : (
          <ul className={APP_LIST}>
            {available.map((app) => {
              const connecting = connectingSlug === app.slug
              return (
                <li
                  key={app.slug}
                  className={APP_CARD}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <AppLogo name={app.name} logo={app.logo} size="lg" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2">
                          <p className="text-sm font-medium wrap-anywhere">{app.name}</p>
                          {app.status === "INITIATED" && (
                            <span className="bg-info/12 text-info rounded-full px-2 py-0.5 text-[11px] font-medium">
                              Awaiting authorization
                            </span>
                          )}
                        </div>
                        <p className="text-muted-foreground mt-0.5 line-clamp-2 text-[13px] leading-5">
                          {app.description || `Use ${app.name} in Orlon Chat.`}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={connectingSlug !== null}
                      aria-label={`${connecting ? "Connecting" : "Connect"} ${app.name}`}
                      className="min-h-8 shrink-0 rounded-full px-3 text-xs font-medium pointer-coarse:min-h-11"
                      onClick={() => void handleConnect(app.slug, app.name)}
                    >
                      {connecting ? (
                        <>
                          <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                          Connecting
                        </>
                      ) : (
                        <>
                          Connect
                          <ArrowUpRight className="ml-1 size-3.5 opacity-70" />
                        </>
                      )}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {!searching && results.hasNextPage && (
          <div className="mt-4 flex flex-col items-center gap-2">
            {results.isFetchNextPageError && (
              <p role="status" className="text-muted-foreground text-sm">Couldn’t load more apps. The apps above are still available.</p>
            )}
            <Button type="button" variant="secondary" disabled={results.isFetching} onClick={() => void results.fetchNextPage()}>
              {results.isFetchingNextPage ? "Loading more apps…" : results.isFetchNextPageError ? "Retry loading more apps" : "Load more apps"}
            </Button>
          </div>
        )}
      </section>
    </WorkspacePage>
  )
}
