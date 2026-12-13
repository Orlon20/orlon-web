"use client"

import {
  EMPTY_PAGE,
  EMPTY_PRIMARY,
  EMPTY_SECONDARY,
  EmptyState,
} from "@/app/components/layout/empty-state"
import {
  DeleteProjectDialog,
  ProjectFormDialog,
} from "@/app/components/projects/project-dialogs"
import { useDelayedLoading } from "@/app/hooks/use-delayed-loading"
import { WorkspacePage } from "@/app/components/layout/workspace-page"
import { SearchField } from "@/components/ui/search-field"
import { formatProjectDate } from "@/lib/projects/format"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { LocalProject } from "@/lib/projects/model"
import { useProjects } from "@/lib/projects/provider"
import { cn } from "@/lib/utils"
import {
  FolderOpen,
  MoreHorizontal,
  Pencil,
  Plus,
  SquarePen,
  Trash2,
} from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"

const ICON = { className: "size-4 shrink-0", strokeWidth: 1.8 } as const

function ProjectCard({
  project,
  count,
  onEdit,
  onDelete,
}: {
  project: LocalProject
  count: number
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <li className="group/card relative min-w-0">
      <div className="bg-card border-border/65 hover:border-border hover:bg-accent/40 ease-standard flex h-full flex-col rounded-2xl border transition-colors duration-(--duration-hover)">
        <Link
          href={`/p/${project.id}`}
          className="focus-visible:ring-ring flex flex-1 flex-col gap-4 rounded-2xl p-4 outline-none focus-visible:ring-[3px] sm:p-5"
        >
          <span className="flex items-center gap-3 pr-9">
            <span className="bg-(--chip) text-foreground/80 grid size-10 shrink-0 place-items-center rounded-xl">
              <FolderOpen {...ICON} data-icon-motion="folder-open" />
            </span>
            <span className="min-w-0">
              <span className="text-foreground block truncate text-base leading-5 font-medium">
                {project.name}
              </span>
              <span className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs tabular-nums">
                <span>
                  {count} {count === 1 ? "chat" : "chats"}
                </span>
                <span aria-hidden>·</span>
                <time dateTime={project.updated_at}>{formatProjectDate(project.updated_at)}</time>
              </span>
            </span>
          </span>
          <span className="text-muted-foreground line-clamp-2 text-sm leading-5 wrap-anywhere">
            {project.instructions || "No project instructions"}
          </span>
        </Link>
      </div>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`${project.name} options`}
            className="text-muted-foreground hover:text-foreground hover:bg-accent data-[state=open]:bg-accent data-[state=open]:text-foreground ease-standard focus-visible:ring-ring absolute top-2.5 right-2.5 grid size-11 place-items-center rounded-full transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] pointer-coarse:size-11 [@media(hover:hover)_and_(pointer:fine)]:top-3 [@media(hover:hover)_and_(pointer:fine)]:right-3 [@media(hover:hover)_and_(pointer:fine)]:size-8 [@media(hover:hover)_and_(pointer:fine)]:rounded-lg [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/card:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover/card:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:data-[state=open]:opacity-100"
          >
            <MoreHorizontal className="size-4" strokeWidth={1.8} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem asChild>
            <Link href={`/?project=${project.id}`}>
              <SquarePen className="size-4" strokeWidth={1.8} />
              New chat in project
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil className="size-4" strokeWidth={1.8} />
            Edit project
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2 className="size-4" strokeWidth={1.8} />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

export function ProjectsView() {
  const { projects, isLoading, chatCounts } = useProjects()
  // One surface open at a time; keyed so each opening starts fresh.
  const [form, setForm] = useState<{
    project?: LocalProject
    n: number
  } | null>(null)
  // The project stays set while the confirmation animates closed.
  const [deleting, setDeleting] = useState<LocalProject | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [query, setQuery] = useState("")
  const openNew = () => setForm({ n: Date.now() })
  const showSkeleton = useDelayedLoading(isLoading && projects.length === 0)
  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return projects
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.instructions || "").toLowerCase().includes(q)
    )
  }, [projects, query])

  const formDialog = (
    <ProjectFormDialog
      key={form?.n ?? "closed"}
      open={!!form}
      onOpenChange={(open) => !open && setForm(null)}
      project={form?.project}
    />
  )

  if (projects.length === 0 && isLoading) {
    return (
      <div
        className={EMPTY_PAGE}
        aria-busy="true"
      >
        {showSkeleton && (
          <div
            className="grid w-full max-w-2xl gap-2.5 sm:grid-cols-3"
            aria-busy
          >
            {Array.from({ length: 3 }, (_, i) => (
              <div
                key={i}
                className="bg-card border-border/40 skeleton-in h-[124px] rounded-2xl border"
              />
            ))}
          </div>
        )}
      </div>
    )
  }

  if (projects.length === 0) {
    return (
      <div className={EMPTY_PAGE}>
        <EmptyState
          icon={<FolderOpen strokeWidth={1.8} data-icon-motion="folder-open" />}
          title="Projects"
          description="Group related chats and give them shared instructions. Projects are saved on this device."
        >
          <button type="button" className={EMPTY_PRIMARY} onClick={openNew}>
            <Plus {...ICON} />
            New project
          </button>
          <Link href="/" className={EMPTY_SECONDARY}>
            <SquarePen {...ICON} />
            Start a chat
          </Link>
        </EmptyState>
        {formDialog}
      </div>
    )
  }

  return (
    <WorkspacePage>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[1.375rem] leading-7 font-medium tracking-tight">
            Projects
          </h1>
          <p className="text-muted-foreground mt-1 text-sm leading-5">
            Chats and shared instructions, saved on this device.
          </p>
        </div>
        <button
          type="button"
          className={cn(EMPTY_PRIMARY, "h-10 shrink-0 md:h-9")}
          onClick={openNew}
        >
          <Plus {...ICON} />
          <span className="max-sm:hidden">New project</span>
          <span className="sm:hidden">New</span>
        </button>
      </div>

      {(projects.length >= 4 || query !== "") && (
        <SearchField label="Search projects" value={query} onChange={setQuery} className="mt-5" />
      )}

      {filteredProjects.length > 0 ? (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              count={chatCounts.get(project.id) ?? 0}
              onEdit={() => setForm({ project, n: Date.now() })}
              onDelete={() => {
                setDeleting(project)
                setDeleteOpen(true)
              }}
            />
          ))}
        </ul>
      ) : (
        <div className="border-border/60 bg-card/40 mt-5 flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
          <p className="text-sm font-medium">No matching projects</p>
          <p className="text-muted-foreground text-[13px]">
            No projects matched &ldquo;{query}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className={cn(EMPTY_SECONDARY, "mt-1 h-9")}
          >
            Clear search
          </button>
        </div>
      )}

      {formDialog}
      {deleting && (
        <DeleteProjectDialog
          project={deleting}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
        />
      )}
    </WorkspacePage>
  )
}
