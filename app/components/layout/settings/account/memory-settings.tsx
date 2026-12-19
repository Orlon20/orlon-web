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
import {
  accountMemoryScope,
  addLocalMemoryNote,
  clearLocalMemories,
  readClientMemoryPreferences,
  readLocalMemories,
  removeLocalMemoryByText,
  writeClientMemoryPreferences,
} from "@/lib/orlon/client-memory"
import type { AccountMemory, MemoryPreferences, SavedMemory } from "@/lib/orlon/memory"
import { cn } from "@/lib/utils"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Bookmark, Trash2 } from "lucide-react"
import { useState } from "react"
import { ToggleRow } from "../appearance/interaction-preferences"
import { AboutYouSettings } from "./about-you-settings"
import {
  Group,
  SETTINGS_DANGER_ACTION,
  SETTINGS_PAGE,
  SettingsAddForm,
  SettingsEmpty,
  SettingsError,
  SettingsSkeleton,
  SettingsUnavailable,
} from "./shared"

const ENDPOINT = "/api/orlon/memories"
const LOCAL_ID_PREFIX = "local:"

type MemoryChange =
  | { preferences: Partial<MemoryPreferences> }
  | { addText: string }
  | { deleteId: string | null; text?: string }

function mergeWithLocalMemories(
  server: AccountMemory,
  username: string | null
): AccountMemory {
  const scope = accountMemoryScope(username)
  const localPrefs = readClientMemoryPreferences(scope)
  const localNotes = readLocalMemories(scope)
  const seen = new Set(server.items.map((item) => item.text.trim().toLowerCase()))
  const merged: SavedMemory[] = [...server.items]
  for (let i = 0; i < localNotes.length; i++) {
    const note = localNotes[i]!
    if (seen.has(note.trim().toLowerCase())) continue
    seen.add(note.trim().toLowerCase())
    merged.push({
      id: `${LOCAL_ID_PREFIX}${i}`,
      text: note,
      project_id: null,
    })
  }
  return {
    enabled: server.localOnly ? localPrefs.enabled : server.enabled,
    history_enabled: server.localOnly ? localPrefs.history_enabled : server.history_enabled,
    items: merged,
    localOnly: server.localOnly,
  }
}

async function requireSuccess(response: Response) {
  if (response.ok) return
  const body = await response.json().catch(() => null)
  throw new Error(body?.error || "Memory is unavailable right now.")
}

export function useAccountMemory(username: string | null) {
  return useQuery({
    queryKey: ["orlon-memory", username],
    enabled: Boolean(username),
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }): Promise<AccountMemory> => {
      const response = await fetch(ENDPOINT, { signal })
      await requireSuccess(response)
      const data = (await response.json()) as AccountMemory
      return mergeWithLocalMemories(data, username)
    },
  })
}

export function MemorySettings() {
  const { account, isInitializing } = useOrlonAccount()
  const signedIn = account.state === "signedIn"
  const username = signedIn ? account.user.username : null
  const key = ["orlon-memory", username]
  const queryClient = useQueryClient()
  const memory = useAccountMemory(username)
  const [draft, setDraft] = useState("")
  const change = useMutation({
    mutationFn: async (action: MemoryChange) => {
      const scope = accountMemoryScope(username)
      if ("preferences" in action) {
        await requireSuccess(await fetchClient(ENDPOINT, {
          method: "PATCH",
          body: JSON.stringify(action.preferences),
        }))
        // Mirror the accepted preference locally only after the server agrees,
        // so a failed update cannot resurface later as a stale local-only value.
        writeClientMemoryPreferences(scope, action.preferences)
      } else if ("addText" in action) {
        addLocalMemoryNote(action.addText, scope)
      } else {
        if (action.deleteId === null) {
          await requireSuccess(await fetchClient(ENDPOINT, { method: "DELETE" }))
          clearLocalMemories(scope)
        } else {
          if (!action.deleteId.startsWith(LOCAL_ID_PREFIX)) {
            await requireSuccess(
              await fetchClient(`${ENDPOINT}?id=${encodeURIComponent(action.deleteId)}`, {
                method: "DELETE",
              })
            )
          }
          if (action.text) removeLocalMemoryByText(action.text, scope)
        }
      }
    },
    onSuccess: (_, action) => {
      if ("addText" in action) setDraft("")
      queryClient.setQueryData<AccountMemory>(key, (current) => {
        if (!current) return current
        if ("preferences" in action) return { ...current, ...action.preferences }
        if ("addText" in action) {
          const text = action.addText.trim()
          const exists = current.items.some(
            (i) => i.text.trim().toLowerCase() === text.toLowerCase()
          )
          return exists
            ? current
            : {
                ...current,
                items: [
                  { id: `${LOCAL_ID_PREFIX}${Date.now()}`, text, project_id: null },
                  ...current.items,
                ],
              }
        }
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
      <Group label="Memory">
        <SettingsEmpty title="Sign in to use memory">
          Save useful details and preferences across chats.
        </SettingsEmpty>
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
    <div className={SETTINGS_PAGE}>
      <Group label="Memory controls">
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

      <Group label="Saved memories" index={2}>
        {enabled && (
          <SettingsAddForm
            value={draft}
            onChange={setDraft}
            onSubmit={(value) => change.mutate({ addText: value })}
            placeholder="Add something to remember (e.g. Call me Alex, prefer TypeScript)..."
            ariaLabel="Add memory"
            maxLength={180}
            disabled={change.isPending}
          />
        )}
        {items.length === 0 ? (
          <SettingsEmpty
            icon={<Bookmark aria-hidden="true" className="size-4" strokeWidth={1.8} />}
            title="No saved memories yet"
          >
            {enabled
              ? "As you chat, Orlon saves preferences and details here automatically."
              : "Turn on saved memory to start saving details."}
          </SettingsEmpty>
        ) : (
          <>
            {!enabled && (
              <p className="text-muted-foreground px-4 py-3 text-sm">
                Memory is paused. You can still review or delete saved details.
              </p>
            )}
            <ul className="divide-(--edge) divide-y">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="ease-standard flex items-center gap-2 py-1.5 ps-4 pe-2 transition-colors duration-(--duration-hover) hover:bg-foreground/[0.02]"
                >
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
                    className="text-muted-icon hover:text-destructive hover:bg-destructive/[0.07] size-10 shrink-0 pointer-coarse:size-11"
                    aria-label={`Delete memory: ${item.text}`}
                    disabled={change.isPending}
                    onClick={() => change.mutate({ deleteId: item.id, text: item.text })}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex justify-end px-3 py-2">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={cn(SETTINGS_DANGER_ACTION, "text-xs")}
                    disabled={change.isPending}
                  >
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
      {change.isError && <SettingsError>{change.error.message}</SettingsError>}
    </div>
  )
}
