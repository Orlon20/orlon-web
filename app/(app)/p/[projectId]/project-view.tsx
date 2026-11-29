"use client"

import { whenOf } from "@/app/(app)/projects/projects-view"
import {
  EMPTY_SECONDARY,
  EmptyState,
} from "@/app/components/layout/empty-state"
import { ProjectChatItem } from "@/app/components/layout/sidebar/project-chat-item"
import {
  DeleteProjectDialog,
  ProjectFormDialog,
} from "@/app/components/projects/project-dialogs"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useChats } from "@/lib/chat-store/chats/provider"
import { EASE_STANDARD } from "@/lib/motion"
import { useProjects } from "@/lib/projects/provider"
import {
  ArrowUp,
  ChevronLeft,
  FolderOpen,
  MessageSquareDashed,
  MoreHorizontal,
  Pencil,
  SlidersHorizontal,
  Trash2,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"

const ICON = { className: "size-4 shrink-0", strokeWidth: 1.8 } as const

export function ProjectView({ projectId }: { projectId: string }) {
  const router = useRouter()
  const { getProject, isLoading } = useProjects()
  const { chats: allChats } = useChats()
  const project = getProject(projectId)
  const chats = useMemo(
    () =>
      allChats
        .filter((c) => c.project_id === projectId)
        .sort(
          (a, b) =>
            +new Date(b.updated_at || b.created_at || 0) -
            +new Date(a.updated_at || a.created_at || 0)
        ),
    [allChats, projectId]
  )
  const [form, setForm] = useState<{
    focus: "name" | "instructions"
    n: number
  } | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  // Leaving after a delete: never flash "not found" on the way out.
  const [leaving, setLeaving] = useState(false)
  const newChatHref = `/?project=${projectId}`

  if (isLoading || (leaving && !project)) return null

  if (!project) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center px-4 py-20">
        <EmptyState
          icon={<FolderOpen strokeWidth={1.8} />}
          title="Project not found"
          description="It may have been deleted, or it was made on another device. Projects are saved on the device they were made on."
        >
          <Link href="/projects" className={EMPTY_SECONDARY}>
            <ChevronLeft {...ICON} />
            All projects
          </Link>
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-20 md:px-6">
      <div
        aria-hidden
        className="bg-background pointer-events-none sticky top-0 z-(--z-raised) -mx-4 h-[calc(var(--spacing-app-header)+env(safe-area-inset-top)+0.25rem)] mask-b-from-60% md:-mx-6 md:h-8"
      />

      <motion.header
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: EASE_STANDARD }}
        className="flex flex-col gap-4"
      >
        <Link
          href="/projects"
          className="text-muted-foreground hover:text-foreground -ml-1 inline-flex w-fit items-center gap-0.5 rounded-md text-[0.875rem] transition-colors"
        >
          <ChevronLeft className="size-4" strokeWidth={1.8} />
          Projects
        </Link>
        <div className="flex items-center gap-3.5">
          <span className="bg-card border-border/70 text-foreground/85 grid size-12 shrink-0 place-items-center rounded-2xl border shadow-[0_1px_2px_rgb(0_0_0/0.04)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]">
            <FolderOpen
              className="size-5"
              strokeWidth={1.8}
              data-icon-motion="folder-open"
            />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl leading-8 font-semibold tracking-tight">
              {project.name}
            </h1>
            <p className="text-muted-foreground text-[0.875rem] tabular-nums">
              {chats.length} {chats.length === 1 ? "chat" : "chats"} · Updated{" "}
              {whenOf(project.updated_at).toLowerCase()}
            </p>
          </div>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Project options"
                className="text-muted-foreground hover:text-foreground hover:bg-accent data-[state=open]:bg-accent ease-standard focus-visible:ring-ring grid size-9 shrink-0 place-items-center rounded-full transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
              >
                <MoreHorizontal className="size-[18px]" strokeWidth={1.8} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem
                onSelect={() => setForm({ focus: "name", n: Date.now() })}
              >
                <Pencil className="size-4" strokeWidth={1.8} />
                Edit project
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => setDeleteOpen(true)}
              >
                <Trash2 className="size-4" strokeWidth={1.8} />
                Delete project
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </motion.header>

      {/* Starts a chat in this project: the home composer, with the project attached. */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: EASE_STANDARD, delay: 0.05 }}
      >
        <Link
          href={newChatHref}
          className="bg-popover border-input group/new hover:border-foreground/20 focus-visible:ring-ring ease-standard mt-6 flex h-14 items-center gap-3 rounded-3xl border pr-2.5 pl-5 shadow-xs transition-[border-color,box-shadow] duration-(--duration-hover) outline-none hover:shadow-[0_8px_24px_-14px_rgb(0_0_0/0.4)] focus-visible:ring-[3px]"
        >
          <span className="text-muted-foreground min-w-0 flex-1 truncate text-[15px]">
            New chat in {project.name}
          </span>
          <span className="bg-foreground text-background ease-standard grid size-9 shrink-0 place-items-center rounded-full transition-transform duration-(--duration-hover) group-hover/new:-translate-y-px">
            <ArrowUp className="size-[18px]" strokeWidth={2} />
          </span>
        </Link>
      </motion.div>

      {/* Instructions every chat here follows. */}
      <motion.section
        aria-label="Project instructions"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: EASE_STANDARD, delay: 0.1 }}
        className="bg-card border-border/60 mt-3 rounded-2xl border p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)] dark:shadow-none"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <SlidersHorizontal
              className="text-muted-foreground size-4"
              strokeWidth={1.8}
            />
            Instructions
          </p>
          <button
            type="button"
            onClick={() => setForm({ focus: "instructions", n: Date.now() })}
            className="text-muted-foreground hover:text-foreground hover:bg-accent ease-standard -mr-1.5 inline-flex h-7 items-center rounded-full px-2.5 text-xs transition-colors duration-(--duration-hover)"
          >
            {project.instructions ? "Edit" : "Add"}
          </button>
        </div>
        {project.instructions ? (
          <p className="text-foreground/80 mt-2 line-clamp-4 text-[0.875rem] leading-5 whitespace-pre-line">
            {project.instructions}
          </p>
        ) : (
          <p className="text-muted-foreground mt-1.5 text-[0.875rem] leading-5">
            Tell Orlon how to answer in this project: who it&apos;s for, the
            tone, what to keep in mind. Every chat here follows it.
          </p>
        )}
      </motion.section>

      <section aria-label="Chats in this project" className="mt-8">
        <h2 className="text-muted-foreground mb-2 px-1 text-[0.8125rem] font-medium">
          Chats
        </h2>
        {chats.length ? (
          <ul className="flex flex-col gap-0.5">
            <AnimatePresence initial={false}>
              {chats.map((chat, i) => (
                <motion.li
                  key={chat.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{
                    duration: 0.28,
                    ease: EASE_STANDARD,
                    delay: Math.min(i, 10) * 0.025,
                  }}
                >
                  <ProjectChatItem chat={chat} formatDate={whenOf} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        ) : (
          <div className="border-border/70 flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
            <MessageSquareDashed
              className="text-muted-foreground size-5"
              strokeWidth={1.8}
            />
            <p className="text-sm font-medium">No chats here yet</p>
            <p className="text-muted-foreground max-w-sm text-[0.875rem] leading-5">
              Start one above, or open any chat&apos;s menu and choose Move to
              project.
            </p>
          </div>
        )}
      </section>

      <ProjectFormDialog
        key={form?.n ?? "closed"}
        open={!!form}
        onOpenChange={(open) => !open && setForm(null)}
        project={project}
        focus={form?.focus}
      />
      <DeleteProjectDialog
        project={project}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={() => {
          setLeaving(true)
          router.push("/projects")
        }}
      />
    </div>
  )
}
