"use client"

import { WorkspacePage } from "@/app/components/layout/workspace-page"
import { SearchField } from "@/components/ui/search-field"
import { formatProjectDate } from "@/lib/projects/format"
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
import { useProjects } from "@/lib/projects/provider"
import {
  ChevronLeft,
  FolderOpen,
  MessageSquareDashed,
  MoreHorizontal,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react"
import { cn } from "@/lib/utils"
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
  const [expandedInstructions, setExpandedInstructions] = useState(false)
  const [chatQuery, setChatQuery] = useState("")
  // Leaving after a delete: never flash "not found" on the way out.
  const [leaving, setLeaving] = useState(false)
  const filteredChats = useMemo(() => {
    const q = chatQuery.trim().toLowerCase()
    if (!q) return chats
    return chats.filter((c) => (c.title || "").toLowerCase().includes(q))
  }, [chats, chatQuery])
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

  const longInstructions = project.instructions.length > 220 || project.instructions.split("\n").length > 4

  return (
    <WorkspacePage narrow>

      <header className="flex flex-col gap-3.5">
        <Link
          href="/projects"
          className="text-muted-foreground hover:text-foreground hover:bg-accent/60 focus-visible:ring-ring -ml-2 inline-flex min-h-10 w-fit items-center gap-1 rounded-full px-2.5 text-[0.875rem] transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11 md:min-h-8"
        >
          <ChevronLeft className="size-4" strokeWidth={1.8} />
          Projects
        </Link>
        <div className="flex items-center gap-3.5">
          <span className="bg-muted/80 border-border/60 text-foreground/85 grid size-10 shrink-0 place-items-center rounded-xl border">
            <FolderOpen
              className="size-4.5"
              strokeWidth={1.8}
              data-icon-motion="folder-open"
            />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl leading-7 font-semibold tracking-tight sm:text-2xl sm:leading-8">
              {project.name}
            </h1>
            <p className="text-muted-foreground text-[0.875rem] tabular-nums">
              {chats.length} {chats.length === 1 ? "chat" : "chats"} ·{" "}
              <time dateTime={project.updated_at}>{formatProjectDate(project.updated_at)}</time>
            </p>
          </div>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Project options"
                className="text-muted-foreground hover:text-foreground hover:bg-accent data-[state=open]:bg-accent ease-standard focus-visible:ring-ring grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] md:size-9"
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
      </header>

      {/* Starts a chat in this project: the home composer, with the project attached. */}
      <Link
        href={newChatHref}
        className="bg-card border-border/70 group/new hover:bg-accent/50 hover:border-border focus-visible:ring-ring ease-standard mt-5 flex h-12 items-center gap-3 rounded-xl border pr-2.5 pl-4 transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px]"
      >
        <span className="text-muted-foreground group-hover/new:text-foreground min-w-0 flex-1 truncate text-sm font-medium transition-colors">
          New chat in {project.name}
        </span>
        <span className="bg-foreground text-background grid size-7 shrink-0 place-items-center rounded-full">
          <Plus className="size-4" strokeWidth={2} />
        </span>
      </Link>

      {/* Instructions every chat here follows. */}
      <section
        aria-label="Project instructions"
        className="bg-card border-border/60 mt-3 rounded-2xl border p-4"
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
            className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring ease-standard -mr-1.5 inline-flex min-h-8 items-center rounded-full px-3 text-xs font-medium transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11"
          >
            {project.instructions ? "Edit" : "Add"}
          </button>
        </div>
        {project.instructions ? (
          <div>
            <p
              className={cn(
                "text-foreground/80 mt-2 text-sm leading-5 whitespace-pre-line wrap-anywhere",
                longInstructions && !expandedInstructions && "line-clamp-4"
              )}
            >
              {project.instructions}
            </p>
            {longInstructions && (
              <button
                type="button"
                onClick={() => setExpandedInstructions((v) => !v)}
                aria-expanded={expandedInstructions}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring -ml-1 inline-flex min-h-8 items-center rounded-full px-1 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11 pointer-coarse:px-2"
              >
                {expandedInstructions ? "Show less" : "Show more"}
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setForm({ focus: "instructions", n: Date.now() })}
            className="text-muted-foreground hover:text-foreground mt-1.5 block w-full text-left text-[0.875rem] leading-5 transition-colors"
          >
            Tell Orlon how to answer in this project: who it&apos;s for, the
            tone, what to keep in mind. Every chat here follows it.
          </button>
        )}
      </section>

      <section aria-label="Chats in this project" className="mt-8">
        <div className="mb-2.5 flex items-center justify-between gap-3 px-1">
          <h2 className="text-muted-foreground text-[0.8125rem] font-medium">
            Chats{chats.length > 0 ? ` (${chats.length})` : ""}
          </h2>
        </div>
        {(chats.length >= 5 || chatQuery !== "") && (
          <SearchField label="Search chats in this project" value={chatQuery} onChange={setChatQuery} className="mb-3" />
        )}
        {chats.length ? (
          filteredChats.length ? (
            <ul className="flex flex-col gap-0.5">
              {filteredChats.map((chat) => (
                <li key={chat.id}>
                  <ProjectChatItem chat={chat} formatDate={formatProjectDate} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="border-border/60 flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-8 text-center">
              <p className="text-sm font-medium">No matching chats</p>
              <button
                type="button"
                onClick={() => setChatQuery("")}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-8 items-center rounded-full px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11"
              >
                Clear search
              </button>
            </div>
          )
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
    </WorkspacePage>
  )
}
