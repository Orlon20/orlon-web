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
import { Input } from "@/components/ui/input"
import { fetchClient } from "@/lib/fetch"
import type { AdaptiveProfile, ProfileLine } from "@/lib/orlon/memory"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Pencil, Trash2 } from "lucide-react"
import { useState } from "react"
import { ToggleRow } from "../appearance/interaction-preferences"
import { Group, SETTINGS_ACTION, SettingsEmpty, SettingsStatus } from "./shared"

const ENDPOINT = "/api/orlon/profile"
const MAX_LINE = 160

type ProfileChange =
  | { enabled: boolean }
  | { add: string }
  | { id: string; text: string }
  | { remove: string }
  | { reset: true }

async function send(action: ProfileChange): Promise<AdaptiveProfile> {
  const request =
    "enabled" in action
      ? fetchClient(ENDPOINT, { method: "PATCH", body: JSON.stringify({ enabled: action.enabled }) })
      : "add" in action
        ? fetchClient(ENDPOINT, { method: "POST", body: JSON.stringify({ text: action.add }) })
        : "text" in action
          ? fetchClient(ENDPOINT, { method: "PUT", body: JSON.stringify({ id: action.id, text: action.text }) })
          : "remove" in action
            ? fetchClient(`${ENDPOINT}?id=${encodeURIComponent(action.remove)}`, { method: "DELETE" })
            : fetchClient(ENDPOINT, { method: "DELETE" })
  const response = await request
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(body?.error || "Personalization is unavailable right now.")
  return body as AdaptiveProfile
}

/**
 * How Orlon adapts to the person: the standing instructions it wrote for itself
 * from how they write and what they ask for, plus lines they wrote themselves.
 * Their own lines always win over learned ones.
 */
export function AdaptiveProfileSettings({ accountKey, memoryEnabled }: { accountKey: string; memoryEnabled: boolean }) {
  const key = ["orlon-adaptive-profile", accountKey]
  const queryClient = useQueryClient()
  const profile = useQuery({
    queryKey: key,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }): Promise<AdaptiveProfile | null> => {
      const response = await fetch(ENDPOINT, { signal })
      if (response.status === 501) return null
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.error || "Couldn’t load your adaptive replies.")
      }
      return response.json()
    },
  })
  const change = useMutation({
    mutationFn: send,
    onSuccess: (next) => queryClient.setQueryData(key, next),
  })
  const [draft, setDraft] = useState("")

  if (profile.isPending) return null
  if (!profile.data) {
    return (
      <SettingsStatus
        title="Adaptive replies"
        action={profile.isError && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={SETTINGS_ACTION}
            onClick={() => void profile.refetch()}
            disabled={profile.isFetching}
          >
            {profile.isFetching ? "Retrying…" : "Try again"}
          </Button>
        )}
      >
        {profile.isError
          ? "Couldn’t load your reply preferences."
          : "Learning reply preferences is unavailable on this server."}
      </SettingsStatus>
    )
  }

  const { enabled, yours, learned, learning } = profile.data
  const active = enabled && memoryEnabled
  const busy = change.isPending
  const add = () => {
    const text = draft.trim()
    if (text.length < 3) return
    change.mutate({ add: text }, { onSuccess: () => setDraft("") })
  }

  return (
    <>
      <Group
        label="Adaptive replies"
        index={1}
        footer="Orlon learns reply preferences that show up across several chats. Your rules take priority. You can edit what Orlon remembers about you in Memory."
      >
        <ToggleRow
          title="Adapt to me"
          description={memoryEnabled ? "Use what Orlon learns about how you like answers." : "Turn on saved memory to enable adaptive replies."}
          checked={active}
          disabled={!memoryEnabled || busy}
          onChange={(value) => change.mutate({ enabled: value })}
        />
      </Group>

      <Group label="Your rules" index={2}>
        {yours.length > 0 && (
          <ul className="divide-(--edge) divide-y">
            {yours.map((line) => (
              <EditableLine
                key={line.id}
                line={line}
                busy={busy}
                onSave={(text, done) => change.mutate({ id: line.id, text }, { onSuccess: done })}
                onRemove={() => change.mutate({ remove: line.id })}
              />
            ))}
          </ul>
        )}
        <form
          className="flex items-center gap-2 px-4 py-3"
          onSubmit={(event) => {
            event.preventDefault()
            add()
          }}
        >
          <Input
            value={draft}
            maxLength={MAX_LINE}
            disabled={busy}
            placeholder="Add a rule, e.g. “Use British spelling”"
            aria-label="Add a rule for how Orlon answers you"
            onChange={(event) => setDraft(event.target.value)}
            className="bg-background h-10 min-w-0 text-sm"
          />
          <Button type="submit" variant="secondary" size="sm" className={SETTINGS_ACTION} disabled={busy || draft.trim().length < 3}>
            Add
          </Button>
        </form>
      </Group>

      <Group label="Learned reply preferences" index={3}>
        {learned.length === 0 ? (
          <SettingsEmpty title="Nothing learned yet">
            {active
              ? "As you chat, Orlon will pick up how you like answers."
              : "Turn on “Adapt to me” to let Orlon learn how you like answers."}
          </SettingsEmpty>
        ) : (
          <ul className="divide-(--edge) divide-y">
            {learned.map((line) => (
              <EditableLine
                key={line.id}
                line={line}
                busy={busy}
                hint={hintOf(line)}
                onSave={(text, done) => change.mutate({ id: line.id, text }, { onSuccess: done })}
                onRemove={() => change.mutate({ remove: line.id })}
              />
            ))}
          </ul>
        )}
        {learning.length > 0 && (
          <p className="text-muted-foreground border-(--edge) border-t px-4 py-3 text-xs leading-5">
            Still unsure about: {learning.map((line) => line.text.replace(/[.:].*$/, "").toLowerCase()).join("; ")}.
          </p>
        )}
        {(learned.length > 0 || learning.length > 0) && (
          <div className="flex justify-end px-3 py-2">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground hover:text-destructive"
                  disabled={busy}
                >
                  Reset what Orlon learned
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Reset what Orlon learned?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This clears learned reply preferences and the rules you added here. You can manage saved details in Memory.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => change.mutate({ reset: true })}>Reset</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </Group>
      {change.isError && (
        <p role="alert" className="text-destructive px-1 text-sm">{change.error.message}</p>
      )}
    </>
  )
}

function hintOf(line: ProfileLine) {
  const kind = line.kind === "topic" ? "Interest" : line.kind === "goal" ? "Goal" : null
  const seen = line.chats ? `seen in ${line.chats} chat${line.chats === 1 ? "" : "s"}` : null
  return [kind, seen].filter(Boolean).join(" · ")
}

function EditableLine({
  line,
  busy,
  hint,
  onSave,
  onRemove,
}: {
  line: ProfileLine
  busy: boolean
  hint?: string
  onSave: (text: string, done: () => void) => void
  onRemove: () => void
}) {
  const [editing, setEditing] = useState<string | null>(null)
  if (editing !== null) {
    return (
      <li className="px-4 py-2.5">
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            const text = editing.trim()
            if (busy || text.length < 3) return
            if (text === line.text) setEditing(null)
            else onSave(text, () => setEditing(null))
          }}
        >
          <Input
            autoFocus
            value={editing}
            maxLength={MAX_LINE}
            aria-label="Edit this rule"
            readOnly={busy}
            onChange={(event) => setEditing(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setEditing(null)
            }}
            className="bg-background h-10 text-sm"
          />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            className={SETTINGS_ACTION}
            disabled={busy || editing.trim().length < 3}
          >
            Save
          </Button>
        </form>
      </li>
    )
  }
  return (
    <li className="flex items-center gap-1 py-2 ps-4 pe-2.5">
      <div className="min-w-0 flex-1 py-1.5">
        <p className="text-sm leading-5 wrap-anywhere">{line.text}</p>
        {hint && <p className="text-muted-foreground mt-0.5 text-xs">{hint}</p>}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-muted-icon hover:text-foreground size-10 shrink-0 pointer-coarse:size-11"
        aria-label={`Edit: ${line.text}`}
        disabled={busy}
        onClick={() => setEditing(line.text)}
      >
        <Pencil aria-hidden="true" className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-muted-icon hover:text-destructive size-10 shrink-0 pointer-coarse:size-11"
        aria-label={`Remove: ${line.text}`}
        disabled={busy}
        onClick={onRemove}
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </Button>
    </li>
  )
}
