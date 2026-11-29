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
import SpotlightCard from "@/components/ui/spotlight-card"
import { EASE_STANDARD } from "@/lib/motion"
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
import { motion } from "motion/react"
import { useTheme } from "next-themes"
import Link from "next/link"
import { useState } from "react"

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
  index,
  onEdit,
  onDelete,
}: {
  project: LocalProject
  count: number
  index: number
  onEdit: () => void
  onDelete: () => void
}) {
  const { resolvedTheme } = useTheme()
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{
        duration: 0.32,
        ease: EASE_STANDARD,
        delay: Math.min(index, 10) * 0.035,
      }}
      className="group/card relative"
    >
      <SpotlightCard
        as="div"
        theme={resolvedTheme === "light" ? "light" : "dark"}
        spotlightColor="var(--foreground)"
        intensity={0.1}
        spotlightSize={220}
        softness={0.8}
        borderGlow={0.35}
        proximity={50}
        smoothing={0.3}
        grain={0.03}
        className="hover:bg-accent ease-standard h-full !rounded-2xl !p-0 shadow-xs transition-[background-color,translate,scale] duration-(--duration-hover) hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] active:duration-(--duration-press) motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_4px_20px_-6px_rgba(0,0,0,0.45)]"
      >
        <Link
          href={`/p/${project.id}`}
          className="focus-visible:ring-ring flex h-full flex-col gap-3 rounded-2xl p-4 outline-none focus-visible:ring-[3px]"
        >
          <span className="flex items-center gap-3 pr-8">
            <span className="bg-muted text-foreground/80 ease-standard grid size-10 shrink-0 place-items-center rounded-xl transition-transform duration-(--duration-hover) group-hover/card:scale-105 motion-reduce:group-hover/card:scale-100">
              <FolderOpen {...ICON} data-icon-motion="folder-open" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[0.9375rem] font-medium">
                {project.name}
              </span>
              <span className="text-muted-foreground block text-[0.8125rem] tabular-nums">
                {count} {count === 1 ? "chat" : "chats"} ·{" "}
                {whenOf(project.updated_at)}
              </span>
            </span>
          </span>
          <span
            className={cn(
              "line-clamp-2 min-h-10 text-[0.875rem] leading-5",
              project.instructions
                ? "text-foreground/70"
                : "text-muted-foreground/70"
            )}
          >
            {project.instructions || "No instructions yet."}
          </span>
        </Link>
      </SpotlightCard>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`${project.name} options`}
            className="text-muted-foreground hover:text-foreground hover:bg-accent data-[state=open]:bg-accent data-[state=open]:text-foreground ease-standard focus-visible:ring-ring absolute top-3 right-3 grid size-8 place-items-center rounded-lg transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] md:opacity-0 md:group-focus-within/card:opacity-100 md:group-hover/card:opacity-100 md:data-[state=open]:opacity-100"
          >
            <MoreHorizontal className="size-4" strokeWidth={1.8} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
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
    </motion.li>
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
  const openNew = () => setForm({ n: Date.now() })
  const showSkeleton = useDelayedLoading(isLoading && projects.length === 0)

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
    <div className="mx-auto w-full max-w-[1080px] px-4 pb-16 md:px-6">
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
          className={cn(EMPTY_PRIMARY, "h-9 shrink-0")}
          onClick={openNew}
        >
          <Plus {...ICON} />
          <span className="max-sm:hidden">New project</span>
          <span className="sm:hidden">New</span>
        </button>
      </div>

      <ul className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((project, i) => (
          <ProjectCard
            key={project.id}
            project={project}
            count={chatCounts.get(project.id) ?? 0}
            index={i}
            onEdit={() => setForm({ project, n: Date.now() })}
            onDelete={() => {
              setDeleting(project)
              setDeleteOpen(true)
            }}
          />
        ))}
      </ul>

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
