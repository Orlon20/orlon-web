"use client"

import { isSupabaseEnabled } from "@/lib/supabase/config"
import { FolderPlusIcon } from "@phosphor-icons/react"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { DialogCreateProject } from "./dialog-create-project"
import { SidebarProjectItem } from "./sidebar-project-item"

type Project = {
  id: string
  name: string
  user_id: string
  created_at: string
}

export function SidebarProject() {
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  const { data: projects = [], isLoading } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: async () => {
      const response = await fetch("/api/projects")
      if (!response.ok) {
        throw new Error("Failed to fetch projects")
      }
      const data = await response.json()
      return Array.isArray(data) ? data : []
    },
  })

  return (
    <div className="mb-1">
      {isSupabaseEnabled && (
        <button
          className="text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground relative flex h-8 w-full items-center gap-2 rounded-md pr-2 pl-9 text-sm transition-colors"
          type="button"
          onClick={() => setIsDialogOpen(true)}
        >
          <FolderPlusIcon size={16} />
          New project
        </button>
      )}

      {isLoading ? null : projects.length > 0 ? (
        <div className="space-y-0.5">
          {projects.map((project) => (
            <SidebarProjectItem key={project.id} project={project} />
          ))}
        </div>
      ) : (
        <p className="text-sidebar-foreground/45 px-2 py-1.5 pl-9 text-xs">
          No projects yet.
        </p>
      )}

      <DialogCreateProject isOpen={isDialogOpen} setIsOpen={setIsDialogOpen} />
    </div>
  )
}
