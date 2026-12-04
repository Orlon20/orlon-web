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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Trash2 } from "lucide-react"
import { useState } from "react"
import {
  Group,
  SETTINGS_ACTION,
  SettingsSkeleton,
  SettingsUnavailable,
} from "./shared"

const endpoint = "/api/orlon/about"
const titles = {
  yours: "Added by you",
  who: "Background",
  work: "Work and studies",
  projects: "Projects and goals",
  life: "Everyday life",
  interests: "Interests and tastes",
  answers: "Reply preferences",
}

type Profile = {
  sections: {
    key: keyof typeof titles
    lines: { id: string; text: string }[]
  }[]
}
type Change = { text: string } | { remove: string } | { reset: true }

async function readProfile(response: Response): Promise<Profile> {
  const body = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(body?.sections)) {
    throw new Error(body?.error || "Your profile is unavailable right now.")
  }
  return body
}

export function AboutYouSettings({
  accountKey,
  enabled,
}: {
  accountKey: string
  enabled: boolean
}) {
  const key = ["orlon-about", accountKey]
  const client = useQueryClient()
  const [draft, setDraft] = useState("")
  const profile = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      readProfile(await fetch(endpoint, { signal })),
    retry: false,
    gcTime: 0,
  })
  const change = useMutation({
    mutationFn: async (change: Change) => {
      if ("text" in change) {
        return readProfile(
          await fetchClient(endpoint, {
            method: "POST",
            body: JSON.stringify(change),
          })
        )
      }
      const url =
        "remove" in change
          ? `${endpoint}?id=${encodeURIComponent(change.remove)}`
          : endpoint
      return readProfile(await fetchClient(url, { method: "DELETE" }))
    },
    onMutate: () => client.cancelQueries({ queryKey: key }),
    onSuccess: (next, action) => {
      client.setQueryData(key, next)
      if ("text" in action) setDraft("")
    },
  })

  if (profile.isPending) return <SettingsSkeleton rows={1} />
  if (!profile.data)
    return (
      <SettingsUnavailable
        title="Couldn’t load About you"
        body={profile.error?.message}
        onRetry={() => void profile.refetch()}
        retrying={profile.isFetching}
      />
    )
  const sections = profile.data.sections.filter(({ lines }) => lines.length)
  return (
    <Group label="About you" index={1}>
      <p className="text-muted-foreground px-4 py-3 text-sm leading-5">
        {enabled
          ? "Orlon updates this profile as you chat. You can also add details in your own words."
          : "Memory is paused. You can still review and remove details here."}
      </p>
      {sections.length === 0 && (
        <p className="text-muted-foreground px-4 pb-3 text-sm leading-5">
          Nothing yet. As you chat, Orlon builds a picture of you here.
        </p>
      )}
      {sections.map(({ key, lines }) => (
        <div key={key} className="px-4 py-3">
          <h4 className="text-muted-foreground mb-1 text-xs font-medium">
            {titles[key]}
          </h4>
          <ul>
            {lines.map(({ id, text }) => (
              <li key={id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 py-1 text-sm leading-5 wrap-anywhere">
                  {text}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-muted-icon hover:text-destructive size-10 shrink-0"
                  aria-label={`Remove detail: ${text}`}
                  disabled={change.isPending}
                  onClick={() => change.mutate({ remove: id })}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {enabled && (
        <form
          className="flex items-center gap-2 px-4 py-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!change.isPending && draft.trim().length >= 3)
              change.mutate({ text: draft.trim() })
          }}
        >
          <Input
            className="bg-background min-w-0"
            aria-label="Detail to add to your profile"
            placeholder="Add a detail about yourself"
            value={draft}
            maxLength={140}
            disabled={change.isPending}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            className={SETTINGS_ACTION}
            disabled={change.isPending || draft.trim().length < 3}
          >
            Add
          </Button>
        </form>
      )}
      {sections.length > 0 && (
        <div className="flex justify-end px-3 py-2">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={change.isPending}
              >
                Clear profile
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Clear your About you profile?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  This removes all details shown here. With memory on, Orlon can
                  build a new profile as you chat.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => change.mutate({ reset: true })}
                >
                  Clear profile
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
      {change.isError && (
        <p role="alert" className="text-destructive px-4 py-2 text-sm">
          {change.error.message}
        </p>
      )}
    </Group>
  )
}
