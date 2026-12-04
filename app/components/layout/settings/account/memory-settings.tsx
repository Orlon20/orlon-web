"use client"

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
import { fetchClient } from "@/lib/fetch"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import type { AccountMemory, MemoryPreferences } from "@/lib/orlon/memory"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Bookmark, Trash2 } from "lucide-react"
import { ToggleRow } from "../appearance/interaction-preferences"
import { AboutYouSettings } from "./about-you-settings"
import { AdaptiveProfileSettings } from "./adaptive-profile-settings"
import {
  Group,
  SETTINGS_PLAIN_ROWS,
  SettingsSkeleton,
  SettingsUnavailable,
} from "./shared"

const ENDPOINT = "/api/orlon/memories"

type MemoryChange =
  | { preferences: Partial<MemoryPreferences> }
  | { deleteId: string | null }

async function requireSuccess(response: Response) {
  if (response.ok) return
  const body = await response.json().catch(() => null)
  throw new Error(body?.error || "Memory is unavailable right now.")
}

export function MemorySettings() {
  const { account, isInitializing } = useOrlonAccount()
  const signedIn = account.state === "signedIn"
  const username = signedIn ? account.user.username : null
  const key = ["orlon-memory", username]
  const queryClient = useQueryClient()
  const memory = useQuery({
    queryKey: key,
    enabled: signedIn,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }): Promise<AccountMemory> => {
      const response = await fetch(ENDPOINT, { signal })
      await requireSuccess(response)
      return response.json()
    },
  })
  const change = useMutation({
    mutationFn: async (action: MemoryChange) => {
      if ("preferences" in action) {
        await requireSuccess(await fetchClient(ENDPOINT, {
          method: "PATCH",
          body: JSON.stringify(action.preferences),
        }))
      } else {
        const path = action.deleteId ? `${ENDPOINT}?id=${encodeURIComponent(action.deleteId)}` : ENDPOINT
        await requireSuccess(await fetchClient(path, { method: "DELETE" }))
      }
    },
    onSuccess: (_, action) => {
      queryClient.setQueryData<AccountMemory>(key, (current) => {
        if (!current) return current
        if ("preferences" in action) return { ...current, ...action.preferences }
        return {
          ...current,
          items: action.deleteId
            ? current.items.filter((item) => item.id !== action.deleteId)
            : [],
        }
      })
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: key, exact: true }),
        queryClient.invalidateQueries({ queryKey: ["orlon-about", username] }),
      ])
    },
  })

  if (isInitializing || (signedIn && memory.isPending)) return <SettingsSkeleton />
  if (!signedIn) {
    return (
      <Group label="Personalization">
        <p className="text-muted-foreground px-4 py-4 text-sm">
          Sign in to save useful details and preferences across chats.
        </p>
      </Group>
    )
  }
  if (!memory.data) {
    return (
      <SettingsUnavailable
        title="Memory is unavailable"
        body={memory.error?.message || "Try again to load your saved memories."}
        onRetry={() => void memory.refetch()}
        retrying={memory.isFetching}
      />
    )
  }

  const { enabled, history_enabled: history, items } = memory.data
  return (
    <div className="flex flex-col gap-7 pb-4">
      <Group label="Memory controls" className={SETTINGS_PLAIN_ROWS}>
        <ToggleRow
          title="Saved memory"
          description="Save useful details and preferences for future chats."
          checked={enabled}
          disabled={change.isPending}
          onChange={(value) => change.mutate({ preferences: { enabled: value } })}
        />
        <ToggleRow
          title="Reference past chats"
          description={enabled
            ? "Use relevant parts of earlier chats for context."
            : "Turn on saved memory to reference past chats."}
          checked={enabled && history}
          disabled={!enabled || change.isPending}
          onChange={(value) => change.mutate({ preferences: { history_enabled: value } })}
        />
      </Group>

      {username && <AboutYouSettings key={username} accountKey={username} enabled={enabled} />}

      <Group label="Saved memories" index={1}>
        {items.length === 0 ? (
          <div className="flex items-start gap-3 px-4 py-4">
            <span className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
              <Bookmark aria-hidden="true" className="size-4" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium">No saved memories yet</p>
              <p className="text-muted-foreground mt-1 text-sm leading-5">
                {enabled
                  ? "As you chat, Orlon can save details you share here."
                  : "Turn on saved memory to start saving details."}
              </p>
            </div>
          </div>
        ) : (
          <>
            {!enabled && (
              <p className="text-muted-foreground px-4 py-3 text-sm">
                Memory is paused. You can still review or delete saved details.
              </p>
            )}
            <ul className="divide-border/60 divide-y">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-2 py-2 ps-4 pe-2.5">
                  <div className="min-w-0 flex-1 py-1.5">
                    <p className="text-sm leading-5 wrap-anywhere">{item.text}</p>
                    {item.project_id && (
                      <p className="text-muted-foreground mt-0.5 text-xs">Project only</p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-muted-icon hover:text-destructive size-10 shrink-0"
                    aria-label={`Delete memory: ${item.text}`}
                    disabled={change.isPending}
                    onClick={() => change.mutate({ deleteId: item.id })}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex justify-end px-3 py-2">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" disabled={change.isPending}>
                    Delete all memories
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete all saved memories?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This permanently clears saved memories and your About you profile. Past chats can still inform replies while “Reference past chats” is on.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => change.mutate({ deleteId: null })}>
                      Delete all
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </>
        )}
      </Group>
      {change.isError && (
        <p role="alert" className="text-destructive px-1 text-sm">{change.error.message}</p>
      )}
      {username && <AdaptiveProfileSettings accountKey={username} memoryEnabled={enabled} />}
    </div>
  )
}
