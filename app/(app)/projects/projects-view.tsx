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
  Search,
  SlidersHorizontal,
  SquarePen,
  Trash2,
  X,
} from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"

const ICON = { className: "size-4 shrink-0", strokeWidth: 1.8 } as const

/** "Today", "Yesterday", "3 days ago", then a date. */
export function whenOf(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const start = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((start(new Date()) - start(d)) / 86_400_000)
  if (days <= 0) return "Today"
  if (days === 1) return "Yesterday"
  if (days < 7) return `${days} days ago`
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(d.getFullYear() !== new Date().getFullYear() && { year: "numeric" }),
  })
}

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
    <li className="group/card relative">
      <div className="bg-card/80 hover:bg-accent/55 ease-standard flex h-full flex-col rounded-3xl transition-colors duration-(--duration-hover)">
        <Link
          href={`/p/${project.id}`}
          className="focus-visible:ring-ring flex flex-1 flex-col gap-3 rounded-3xl p-4.5 outline-none focus-visible:ring-[3px] sm:p-5"
        >
          <span className="flex items-center gap-3 pr-9">
            <span className="bg-(--chip) text-foreground/80 grid size-10 shrink-0 place-items-center rounded-2xl">
              <FolderOpen {...ICON} data-icon-motion="folder-open" />
            </span>
            <span className="min-w-0">
              <span className="text-foreground block truncate text-[14.5px] leading-tight font-medium">
                {project.name}
              </span>
              <span className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs tabular-nums">
                <span>
                  {count} {count === 1 ? "chat" : "chats"}
                </span>
                <span aria-hidden>·</span>
                <span>{whenOf(project.updated_at)}</span>
              </span>
            </span>
          </span>
          <span
            className={cn(
              "line-clamp-2 min-h-10 text-[13px] leading-5",
              project.instructions
                ? "text-foreground/75"
                : "text-muted-foreground/65"
            )}
          >
            {project.instructions || "No custom instructions yet."}
          </span>
          {project.instructions && (
            <span className="text-muted-foreground mt-auto inline-flex w-fit items-center gap-1.5 pt-0.5 text-[11.5px] font-medium">
              <SlidersHorizontal className="size-3" strokeWidth={1.8} />
              Custom instructions
            </span>
          )}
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
    const sorted = [...projects].sort(
      (a, b) =>
        +new Date(b.updated_at || b.created_at || 0) -
        +new Date(a.updated_at || a.created_at || 0)
    )
    if (!q) return sorted
    return sorted.filter(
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
          description="Keep related chats together, with instructions every chat in the project follows. Projects are saved on this device."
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
    <div className="mx-auto w-full max-w-[1080px] px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-16 md:px-6 md:pl-[max(1.5rem,env(safe-area-inset-left))] md:pr-[max(1.5rem,env(safe-area-inset-right))]">
      <div
        aria-hidden
        className="bg-background pointer-events-none sticky top-0 z-(--z-raised) -mx-4 h-[calc(var(--spacing-app-header)+env(safe-area-inset-top)+0.25rem)] mask-b-from-60% md:-mx-6 md:h-8"
      />
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[1.375rem] leading-7 font-medium tracking-tight">
            Projects
          </h1>
          <p className="text-muted-foreground text-[0.875rem] leading-5">
            Related chats and their instructions, kept together on this device.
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

      {projects.length >= 4 && (
        <div className="relative mt-4">
          <Search
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            strokeWidth={1.8}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.preventDefault()
                setQuery("")
              }
            }}
            placeholder="Search projects..."
            aria-label="Search projects"
            className="bg-card border-border/60 placeholder:text-muted-foreground focus:border-border focus:ring-ring/30 h-11 w-full rounded-full border pr-10 pl-10 text-[15px] transition-[border-color,box-shadow] outline-none focus:ring-[3px] pointer-coarse:h-11 pointer-coarse:text-base [@media(hover:hover)_and_(pointer:fine)]:h-10 [@media(hover:hover)_and_(pointer:fine)]:text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-full transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:size-11"
            >
              <X className="size-3.5" strokeWidth={2} />
            </button>
          )}
        </div>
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
    </div>
  )
}
