"use client"

import { toast } from "@/components/ui/toast"
import type { Chats } from "@/lib/chat-store/types"
import { PROJECT_NAME_MAX } from "@/lib/projects/model"
import { useProjects } from "@/lib/projects/provider"
import { cn } from "@/lib/utils"
import { Check, FolderMinus, FolderOpen, Loader2, Plus } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useState } from "react"
import { ProjectSurface } from "./project-surface"

const ROW =
  "group/row hover:bg-accent focus-visible:bg-accent ease-standard flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left outline-none transition-colors duration-(--duration-hover) disabled:pointer-events-none"

function Tile({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        "bg-muted text-foreground/80 grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-4",
        className
      )}
    >
      {children}
    </span>
  )
}

/**
 * Picks the project a chat belongs to: every project as a row, the current
 * one marked, a way to start a new project right here, and a way back out.
 */
export function MoveToProjectDialog({
  chat,
  open,
  onOpenChange,
}: {
  chat: Pick<Chats, "id" | "title" | "project_id">
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { projects, chatCounts, createProject, moveChat, getProject } =
    useProjects()
  const [busy, setBusy] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState("")
  const current = chat.project_id ?? null
  const showForm = creating || projects.length === 0

  const close = () => {
    onOpenChange(false)
    // Reset after the surface has animated away.
    window.setTimeout(() => {
      setCreating(false)
      setName("")
      setBusy(null)
    }, 300)
  }

  const move = async (projectId: string | null, label?: string) => {
    if (busy) return
    setBusy(projectId ?? "none")
    try {
      await moveChat(chat.id, projectId)
      toast({
        title: projectId ? `Moved to ${label}` : "Removed from project",
        status: "success",
      })
      close()
    } catch {
      setBusy(null)
    }
  }

  const createAndMove = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy || !name.trim()) return
    setBusy("new")
    const project = await createProject(name)
    if (!project) {
      setBusy(null)
      return
    }
    setBusy(null)
    await move(project.id, project.name)
  }

  return (
    <ProjectSurface
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title={current ? "Move to another project" : "Move to project"}
      description={
        <>
          <span className="text-foreground/85">
            {chat.title || "Untitled chat"}
          </span>
          {current && getProject(current) && (
            <> is in {getProject(current)!.name}.</>
          )}
        </>
      }
      className="px-3 md:px-4"
    >
      <ul className="flex flex-col gap-0.5">
        {projects.map((p, i) => {
          const here = p.id === current
          const count = chatCounts.get(p.id) ?? 0
          return (
            <motion.li
              key={p.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: Math.min(i, 8) * 0.025 }}
            >
              <button
                type="button"
                disabled={here || !!busy}
                onClick={() => move(p.id, p.name)}
                className={cn(ROW, here && "bg-selected")}
              >
                <Tile>
                  <FolderOpen strokeWidth={1.8} />
                </Tile>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {p.name}
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {count} {count === 1 ? "chat" : "chats"}
                  </span>
                </span>
                {here ? (
                  <span className="text-muted-foreground flex items-center gap-1 text-xs">
                    <Check className="size-3.5" strokeWidth={2.2} />
                    Here now
                  </span>
                ) : busy === p.id ? (
                  <Loader2 className="text-muted-foreground size-4 animate-spin" />
                ) : null}
              </button>
            </motion.li>
          )
        })}
      </ul>

      <AnimatePresence initial={false} mode="wait">
        {showForm ? (
          <motion.form
            key="form"
            onSubmit={createAndMove}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={cn("overflow-hidden", projects.length > 0 && "mt-1")}
          >
            <div className="bg-muted/50 dark:bg-muted/30 flex items-center gap-2 rounded-xl p-1.5 pl-3">
              <Plus
                className="text-muted-foreground size-4 shrink-0"
                strokeWidth={1.8}
              />
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={PROJECT_NAME_MAX}
                placeholder={
                  projects.length
                    ? "New project name"
                    : "Name your first project"
                }
                aria-label="New project name"
                // Focused only after "New project" is tapped, never as the
                // surface opens, so a phone keyboard never jumps up unasked.
                autoFocus={creating}
                className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent py-1.5 text-[15px] outline-none md:text-sm"
              />
              <button
                type="submit"
                disabled={!name.trim() || !!busy}
                className="bg-foreground text-background hover:bg-foreground/90 ease-standard focus-visible:ring-ring inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-[background-color,opacity] duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11 disabled:opacity-35"
              >
                {busy === "new" && (
                  <Loader2 className="size-3.5 animate-spin" />
                )}
                Create and move
              </button>
            </div>
          </motion.form>
        ) : (
          <motion.div
            key="new"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              disabled={!!busy}
              onClick={() => setCreating(true)}
              className={ROW}
            >
              <Tile className="border-border border border-dashed bg-transparent">
                <Plus strokeWidth={1.8} />
              </Tile>
              <span className="text-sm">New project</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {current && (
        <>
          <div aria-hidden className="bg-border/60 mx-2.5 my-2 h-px" />
          <button
            type="button"
            disabled={!!busy}
            onClick={() => move(null)}
            className={cn(ROW, "text-muted-foreground hover:text-foreground")}
          >
            <Tile className="bg-transparent">
              {busy === "none" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <FolderMinus strokeWidth={1.8} />
              )}
            </Tile>
            <span className="text-sm">Remove from project</span>
          </button>
        </>
      )}
    </ProjectSurface>
  )
}
