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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Trash2 } from "lucide-react"
import { useState } from "react"
import {
  Group,
  SETTINGS_DANGER_ACTION,
  SettingsAddForm,
  SettingsError,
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
  localOnly?: boolean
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
  if (profile.data?.localOnly) return null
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
          ? "Orlon learns useful details as you chat. Add anything you’d like it to remember."
          : "Memory is paused. You can still review and remove details here."}
      </p>
      {sections.map(({ key, lines }) => (
        <div key={key} className="px-4 py-3">
          <h4 className="text-muted-foreground mb-1.5 text-xs font-medium">
            {titles[key]}
          </h4>
          <ul className="flex flex-col">
            {lines.map(({ id, text }) => (
              <li
                key={id}
                className="ease-standard -mx-2 flex items-center justify-between gap-2 rounded-lg px-2 transition-colors duration-(--duration-hover) hover:bg-foreground/[0.025]"
              >
                <span className="min-w-0 py-1.5 text-sm leading-5 wrap-anywhere">
                  {text}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-muted-icon hover:text-destructive hover:bg-destructive/[0.07] size-10 shrink-0 pointer-coarse:size-11"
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
        <SettingsAddForm
          value={draft}
          onChange={setDraft}
          onSubmit={(text) => change.mutate({ text })}
          ariaLabel="Detail to add to your profile"
          placeholder="Something to remember"
          maxLength={140}
          disabled={change.isPending}
        />
      )}
      {sections.length > 0 && (
        <div className="flex justify-end px-3 py-2">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={SETTINGS_DANGER_ACTION}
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
        <div className="px-3 py-2.5">
          <SettingsError>{change.error.message}</SettingsError>
        </div>
      )}
    </Group>
  )
}
