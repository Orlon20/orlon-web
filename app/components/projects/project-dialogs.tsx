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
import {
  PROJECT_INSTRUCTIONS_MAX,
  PROJECT_NAME_MAX,
  type LocalProject,
} from "@/lib/projects/model"
import { useProjects } from "@/lib/projects/provider"
import { cn } from "@/lib/utils"
import { Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useId, useState } from "react"
import {
  ProjectSurface,
  SURFACE_PRIMARY,
  SURFACE_SECONDARY,
} from "./project-surface"

const FIELD =
  "bg-muted/50 dark:bg-muted/30 placeholder:text-muted-foreground focus:bg-background focus:border-border focus:ring-ring/30 ease-standard w-full rounded-xl border border-transparent px-3.5 text-[15px] outline-none transition-[background-color,border-color,box-shadow] duration-(--duration-hover) focus:ring-[3px] md:text-sm"

/**
 * Creates a project, or edits one: a name and optional instructions that
 * every chat in the project follows. A new project opens straight away.
 */
export function ProjectFormDialog({
  open,
  onOpenChange,
  project,
  focus = "name",
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Editing this project; creating when absent. */
  project?: LocalProject
  /** Which field to start in when editing. */
  focus?: "name" | "instructions"
}) {
  const { createProject, updateProject } = useProjects()
  const router = useRouter()
  const ids = useId()
  const [name, setName] = useState(project?.name ?? "")
  const [instructions, setInstructions] = useState(project?.instructions ?? "")
  const [saving, setSaving] = useState(false)
  const editing = !!project
  const unchanged =
    editing &&
    name.trim() === project.name &&
    instructions.trim() === project.instructions

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving || !name.trim() || unchanged) return
    setSaving(true)
    try {
      if (project) {
        await updateProject(project.id, { name, instructions })
        onOpenChange(false)
      } else {
        const created = await createProject(name, instructions)
        if (!created) return
        onOpenChange(false)
        router.push(`/p/${created.id}`)
      }
    } catch {
      /* the provider already said what went wrong */
    } finally {
      setSaving(false)
    }
  }

  const left = PROJECT_INSTRUCTIONS_MAX - instructions.length

  return (
    <ProjectSurface
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit project" : "New project"}
      description={
        editing
          ? "Changes apply to the next message in every chat here."
          : "Keep related chats together, with instructions they all follow."
      }
      footer={
        <>
          <button
            type="button"
            className={SURFACE_SECONDARY}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </button>
          <button
            type="submit"
            form={`${ids}-form`}
            disabled={!name.trim() || saving || unchanged}
            className={SURFACE_PRIMARY}
          >
            {saving && <Loader2 className="size-3.5 animate-spin" />}
            {editing ? "Save" : "Create project"}
          </button>
        </>
      }
    >
      <form
        id={`${ids}-form`}
        onSubmit={submit}
        className="flex flex-col gap-4"
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-muted-foreground text-xs font-medium">
            Name
          </span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={PROJECT_NAME_MAX}
            placeholder="Launch plan, Thesis, Job search…"
            autoFocus={!editing || focus === "name"}
            className={cn(FIELD, "h-11")}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-muted-foreground text-xs font-medium">
              Instructions <span className="font-normal">(optional)</span>
            </span>
            <span
              className={cn(
                "text-[11px] tabular-nums",
                left <= 100 ? "text-warning" : "text-muted-foreground"
              )}
            >
              {left.toLocaleString()} left
            </span>
          </span>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            maxLength={PROJECT_INSTRUCTIONS_MAX}
            rows={4}
            autoFocus={editing && focus === "instructions"}
            placeholder="e.g. Keep answers short and practical."
            className={cn(
              FIELD,
              "[field-sizing:content] max-h-[40dvh] min-h-28 resize-none py-3 leading-relaxed"
            )}
          />
        </label>
      </form>
    </ProjectSurface>
  )
}

/** Deleting a project keeps its chats; they move back to the main list. */
export function DeleteProjectDialog({
  project,
  open,
  onOpenChange,
  onDeleted,
}: {
  project: LocalProject
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Runs as the deletion starts (e.g. to leave the project's page). */
  onDeleted?: () => void
}) {
  const { deleteProject, chatCounts } = useProjects()
  const count = chatCounts.get(project.id) ?? 0
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {project.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {count
              ? `Its ${count === 1 ? "chat stays" : `${count} chats stay`} and ${count === 1 ? "moves" : "move"} back to your chat list. The project's instructions are deleted.`
              : "The project and its instructions are deleted."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive hover:bg-destructive/90 text-white"
            onClick={async () => {
              onOpenChange(false)
              onDeleted?.()
              try {
                await deleteProject(project.id)
              } catch {
                /* reported by the provider */
              }
            }}
          >
            Delete project
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
