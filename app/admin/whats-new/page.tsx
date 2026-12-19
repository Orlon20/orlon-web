"use client"

import { AdminConfirm } from "@/app/admin/admin-confirm"
import { useAdminPermissions } from "@/app/admin/admin-permissions"
import {
  AdminEmpty,
  AdminQueryError,
  AdminSkeleton,
} from "@/app/admin/admin-state"
import { PageHead, Panel, SectionLocked } from "@/app/admin/admin-ui"
import { useAdminAction, useAdminWhatsNew } from "@/app/admin/use-admin"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatDate } from "@/lib/admin/format"
import type { AdminWhatsNewEntry } from "@/lib/admin/types"
import { cn } from "@/lib/utils"
import { Loader2, Megaphone, Minus, Pencil, Plus, Sparkles } from "lucide-react"
import { useMemo, useState } from "react"

// The proxy's own limits (whats-new.js), checked here first so the form
// says what is wrong before anything is sent.
const VERSION = /^\d+\.\d+(?:\.\d+)?$/
const LIMITS = { title: 60, heading: 40, text: 160, items: 8 }

type Draft = { version: string; title: string; items: [string, string][] }
const EMPTY: Draft = { version: "", title: "", items: [["", ""]] }

function problemOf(draft: Draft): string | null {
  if (!VERSION.test(draft.version.trim())) return "Use a version like 2.8.0."
  if (!draft.title.trim()) return "Add a title."
  const items = draft.items.filter(([h, t]) => h.trim() || t.trim())
  if (!items.length) return "Add at least one item."
  if (items.some(([h]) => !h.trim())) return "Each item needs a short heading."
  return null
}

const byVersion = (a: string, b: string) => {
  const pa = a.split(".").map(Number)
  const pb = b.split(".").map(Number)
  for (let i = 0; i < 3; i++) if ((pb[i] ?? 0) !== (pa[i] ?? 0)) return (pb[i] ?? 0) - (pa[i] ?? 0)
  return 0
}

/** The notes as people see them in the app, so the owner can judge length. */
function Preview({ draft }: { draft: Draft }) {
  const items = draft.items.filter(([h, t]) => h.trim() || t.trim())
  return (
    <div className="bg-background border-border/60 mx-auto w-full max-w-sm rounded-2xl border p-5">
      <div className="flex items-center gap-2">
        <Sparkles className="text-muted-foreground size-4" strokeWidth={1.8} />
        <p className="text-muted-foreground text-xs">
          What’s new{draft.version.trim() ? ` in ${draft.version.trim()}` : ""}
        </p>
      </div>
      <p className="mt-2 text-lg font-semibold tracking-tight">
        {draft.title.trim() || "Your title"}
      </p>
      <ul className="mt-4 flex flex-col gap-3">
        {(items.length ? items : [["First change", "What it means for people, in one sentence."]]).map(
          ([heading, text], i) => (
            <li key={i} className="flex gap-3">
              <span className="bg-foreground mt-2 size-1.5 shrink-0 rounded-full" />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{heading || "Heading"}</span>
                {text && <span className="text-muted-foreground block text-sm leading-5">{text}</span>}
              </span>
            </li>
          )
        )}
      </ul>
    </div>
  )
}

function Counter({ value, max }: { value: string; max: number }) {
  if (value.length < max * 0.8) return null
  return (
    <span className={cn("text-[11px] tabular-nums", value.length > max ? "text-destructive" : "text-muted-foreground")}>
      {value.length}/{max}
    </span>
  )
}

export default function WhatsNewPage() {
  const { isOwner } = useAdminPermissions()
  const notes = useAdminWhatsNew(isOwner)
  const action = useAdminAction()
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)

  const entries = useMemo(
    () =>
      Object.values(notes.data?.entries ?? {}).sort((a, b) => byVersion(a.version, b.version)),
    [notes.data]
  )
  const editing = entries.some((e) => e.version === draft.version.trim())
  const problem = problemOf(draft)

  if (!isOwner) {
    return (
      <SectionLocked
        title="What's new"
        detail="Release notes are shown to everyone, so only the owner can publish them."
      />
    )
  }

  const setItem = (index: number, part: 0 | 1, value: string) =>
    setDraft((d) => ({
      ...d,
      items: d.items.map((item, i) =>
        i === index ? ((part === 0 ? [value, item[1]] : [item[0], value]) as [string, string]) : item
      ),
    }))

  const save = async () => {
    setMessage(null)
    try {
      await action.mutateAsync({
        path: "/whats-new",
        body: {
          version: draft.version.trim(),
          title: draft.title.trim(),
          items: draft.items
            .map(([h, t]) => [h.trim(), t.trim()])
            .filter(([h, t]) => h || t),
        },
      })
      setMessage({ text: `Published What's new for ${draft.version.trim()}.` })
      await notes.refetch()
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "That didn't save.", error: true })
    }
  }

  const remove = async (entry: AdminWhatsNewEntry) => {
    setMessage(null)
    try {
      await action.mutateAsync({
        path: `/whats-new?v=${encodeURIComponent(entry.version)}`,
        method: "DELETE",
      })
      setMessage({ text: `Removed What's new for ${entry.version}.` })
      if (draft.version.trim() === entry.version) setDraft(EMPTY)
      await notes.refetch()
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "That didn't work.", error: true })
    }
  }

  return (
    <div className="space-y-5">
      <PageHead
        title="What's new"
        description="The notes people see after an update. Keep them short: what changed and why it matters to them."
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Panel
          title={editing ? `Edit ${draft.version.trim()}` : "Write release notes"}
          hint="Up to eight items. Publishing again under the same version replaces it."
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (!problem) void save()
            }}
          >
            <div className="grid gap-3 sm:grid-cols-[140px_minmax(0,1fr)]">
              <label className="flex flex-col gap-1.5">
                <span className="text-muted-foreground text-xs font-medium">Version</span>
                <Input
                  value={draft.version}
                  onChange={(e) => setDraft((d) => ({ ...d, version: e.target.value }))}
                  placeholder="2.8.0"
                  className="h-9 font-mono text-sm"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-muted-foreground flex items-center justify-between text-xs font-medium">
                  Title <Counter value={draft.title} max={LIMITS.title} />
                </span>
                <Input
                  value={draft.title}
                  maxLength={LIMITS.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                  placeholder="Faster answers and a new sidebar"
                  className="h-9 text-sm"
                />
              </label>
            </div>

            <div className="flex flex-col gap-2.5">
              <span className="text-muted-foreground text-xs font-medium">Items</span>
              {draft.items.map(([heading, text], i) => (
                <div key={i} className="border-border/60 flex gap-2 rounded-lg border p-2.5">
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <Input
                      value={heading}
                      maxLength={LIMITS.heading}
                      onChange={(e) => setItem(i, 0, e.target.value)}
                      placeholder="Heading"
                      aria-label={`Item ${i + 1} heading`}
                      className="h-8 pointer-coarse:min-h-11 text-sm font-medium"
                    />
                    <Input
                      value={text}
                      maxLength={LIMITS.text}
                      onChange={(e) => setItem(i, 1, e.target.value)}
                      placeholder="One sentence on what it means for people"
                      aria-label={`Item ${i + 1} text`}
                      className="h-8 pointer-coarse:min-h-11 text-sm"
                    />
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove item ${i + 1}`}
                    className="size-8 pointer-coarse:size-11 shrink-0"
                    disabled={draft.items.length === 1}
                    onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((_, j) => j !== i) }))}
                  >
                    <Minus className="size-4" />
                  </Button>
                </div>
              ))}
              {draft.items.length < LIMITS.items && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 pointer-coarse:min-h-11 w-fit rounded-full px-3 text-xs"
                  onClick={() => setDraft((d) => ({ ...d, items: [...d.items, ["", ""]] }))}
                >
                  <Plus className="size-3.5" />
                  Add item
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" size="sm" className="h-8 pointer-coarse:min-h-11 rounded-full px-4 text-xs" disabled={Boolean(problem) || action.isPending}>
                {action.isPending && <Loader2 className="size-3.5 animate-spin" />}
                {editing ? "Update" : "Publish"}
              </Button>
              {draft !== EMPTY && (
                <Button type="button" size="sm" variant="ghost" className="h-8 pointer-coarse:min-h-11 rounded-full px-3 text-xs" onClick={() => setDraft(EMPTY)}>
                  Start over
                </Button>
              )}
              {problem && (draft.version || draft.title) && (
                <span className="text-muted-foreground text-xs">{problem}</span>
              )}
            </div>
          </form>
        </Panel>

        <div className="flex flex-col gap-2">
          <p className="text-muted-foreground px-1 text-xs font-medium">Preview</p>
          <Preview draft={draft} />
        </div>
      </div>

      <Panel title="Published" hint="Newest version first." flush>
        {notes.isPending ? (
          <div className="p-4"><AdminSkeleton rows={3} /></div>
        ) : notes.isError ? (
          <div className="p-4"><AdminQueryError error={notes.error} onRetry={() => notes.refetch()} /></div>
        ) : entries.length === 0 ? (
          <div className="p-4">
            <AdminEmpty icon={Megaphone} title="Nothing published yet" detail="Notes you publish appear in the app after people update." />
          </div>
        ) : (
          <ul className="divide-border/50 divide-y">
            {entries.map((entry) => (
              <li key={entry.version} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate text-sm font-medium" title={entry.title}>
                    <span className="text-muted-foreground mr-2 font-mono text-xs">{entry.version}</span>
                    {entry.title}
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    {entry.items.length} {entry.items.length === 1 ? "item" : "items"} · updated {formatDate(entry.updated)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 pointer-coarse:min-h-11 rounded-full px-3 text-xs"
                    onClick={() => {
                      setMessage(null)
                      setDraft({ version: entry.version, title: entry.title, items: entry.items.map((it) => [...it] as [string, string]) })
                      window.scrollTo({ top: 0, behavior: "smooth" })
                    }}
                  >
                    <Pencil className="size-3" />
                    Edit
                  </Button>
                  <AdminConfirm
                    title={`Remove What's new for ${entry.version}?`}
                    description="People who haven't seen it yet won't be shown these notes. This is recorded in the audit log."
                    confirmLabel="Remove"
                    onConfirm={() => remove(entry)}
                  >
                    <Button size="sm" variant="ghost" className="text-destructive h-7 pointer-coarse:min-h-11 rounded-full px-3 text-xs" disabled={action.isPending}>
                      Remove
                    </Button>
                  </AdminConfirm>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {message && (
        <p className={message.error ? "text-destructive text-sm" : "text-muted-foreground text-sm"}>{message.text}</p>
      )}
    </div>
  )
}
