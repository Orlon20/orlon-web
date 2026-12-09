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
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { getCachedChats } from "@/lib/chat-store/chats/api"
import { useChats } from "@/lib/chat-store/chats/provider"
import { getCachedMessages } from "@/lib/chat-store/messages/api"
import { useMessages } from "@/lib/chat-store/messages/provider"
import { clearChatStores } from "@/lib/chat-store/persist"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { orlonTurnOf } from "@/lib/orlon/chat-annotations"
import { deleteOrlonCopies } from "@/lib/orlon/delete-conversation"
import { shownText } from "@/lib/orlon/reply-repair"
import { readProjects } from "@/lib/projects/store"
import { cn } from "@/lib/utils"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Group, SETTINGS_ACTION } from "./shared"

/** Every chat on this device as one readable file: final text and sources. */
async function exportFile() {
  const chats = await getCachedChats()
  const projects = await readProjects().catch(() => [])
  const conversations = await Promise.all(
    chats.map(async (chat) => {
      const messages = await getCachedMessages(chat.id)
      return {
        id: chat.id,
        title: chat.title,
        created_at: chat.created_at,
        updated_at: chat.updated_at,
        model: chat.model,
        project_id: chat.project_id ?? null,
        messages: messages.map((m) => {
          const turn =
            m.role === "assistant" ? orlonTurnOf(m.annotations) : null
          return {
            role: m.role,
            content:
              m.role === "assistant"
                ? shownText(m as Parameters<typeof shownText>[0])
                : m.content,
            created_at:
              m.createdAt && !Number.isNaN(new Date(m.createdAt).getTime())
                ? new Date(m.createdAt).toISOString()
                : null,
            ...(turn?.sources.length
              ? {
                  sources: turn.sources.map(({ url, title }) => ({
                    url,
                    title,
                  })),
                }
              : {}),
          }
        }),
      }
    })
  )
  const data = {
    app: "Orlon",
    exported_at: new Date().toISOString(),
    projects: projects.map(({ id, name, instructions }) => ({
      id,
      name,
      instructions,
    })),
    chats: conversations,
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `orlon-chats-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return conversations.length
}

function ActionRow({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="text-muted-foreground mt-0.5 block text-sm leading-5">
          {description}
        </span>
      </span>
      {children}
    </div>
  )
}

export function DataSettings({ onNavigate }: { onNavigate: () => void }) {
  const router = useRouter()
  const { resetChats } = useChats()
  const { resetMessages } = useMessages()
  const signedIn = useOrlonAccount().account.state === "signedIn"
  const [exporting, setExporting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const handleExport = async () => {
    setExporting(true)
    try {
      const count = await exportFile()
      toast({
        title: count
          ? `Exported ${count} ${count === 1 ? "chat" : "chats"}`
          : "There are no chats to export yet",
        status: count ? "success" : "info",
      })
    } catch {
      toast({ title: "Couldn't export your chats. Try again.", status: "error" })
    } finally {
      setExporting(false)
    }
  }

  const handleDeleteAll = async () => {
    setDeleting(true)
    try {
      const chats = await getCachedChats()
      // Orlon's copies first: once the local list is gone, there is no record
      // of which conversations to remove.
      await deleteOrlonCopies(chats.map((chat) => chat.id))
      await clearChatStores()
      await Promise.allSettled([resetChats(), resetMessages()])
      window.dispatchEvent(new Event("orlon:chats-reset"))
      setConfirmOpen(false)
      toast({
        title: chats.length
          ? `Deleted ${chats.length} ${chats.length === 1 ? "chat" : "chats"}`
          : "There were no chats to delete",
        status: "success",
      })
      onNavigate()
      router.push("/")
    } catch {
      toast({
        title: "Some chats couldn't be deleted. Try again.",
        status: "error",
      })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 pb-8">
      <Group
        label="Your chats"
        footer="The export is a JSON file with each chat's messages and the sources its answers cited."
      >
        <ActionRow
          title="Export chats"
          description="Download every chat on this device."
        >
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className={SETTINGS_ACTION}
            onClick={handleExport}
            disabled={exporting}
          >
            {exporting ? "Exporting…" : "Export"}
          </Button>
        </ActionRow>
        <ActionRow
          title="Delete all chats"
          description={
            signedIn
              ? "Removes them here, from Orlon's servers and from your other devices."
              : "Removes them from this device and from Orlon's servers."
          }
        >
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className={cn(
              SETTINGS_ACTION,
              "text-destructive hover:text-destructive"
            )}
            onClick={() => setConfirmOpen(true)}
            disabled={deleting}
          >
            Delete all
          </Button>
        </ActionRow>
      </Group>

      <AlertDialog
        open={confirmOpen}
        onOpenChange={(open) => !deleting && setConfirmOpen(open)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all chats?</AlertDialogTitle>
            <AlertDialogDescription>
              Every chat and its messages will be deleted for good. Projects
              and saved memories are kept. This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                // Stay open until the work is done, then close from the handler.
                event.preventDefault()
                void handleDeleteAll()
              }}
              disabled={deleting}
              className="bg-destructive hover:bg-destructive/90 text-white"
            >
              {deleting ? "Deleting…" : "Delete all chats"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
