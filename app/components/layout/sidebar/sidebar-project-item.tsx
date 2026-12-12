"use client"

import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import useClickOutside from "@/app/hooks/use-click-outside"
import { fetchClient } from "@/lib/fetch"
import { cn } from "@/lib/utils"
import { Check, FolderIcon, X } from "@phosphor-icons/react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useCallback, useMemo, useRef, useState } from "react"
import { SidebarProjectMenu } from "./sidebar-project-menu"

type Project = {
  id: string
  name: string
  user_id: string
  created_at: string
}

type SidebarProjectItemProps = {
  project: Project
}

export function SidebarProjectItem({ project }: SidebarProjectItemProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState(project.name || "")
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const lastProjectNameRef = useRef(project.name)
  const isMobile = useBreakpoint(768)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const pathname = usePathname()
  const queryClient = useQueryClient()

  if (!isEditing && lastProjectNameRef.current !== project.name) {
    lastProjectNameRef.current = project.name
    setEditName(project.name || "")
  }

  const updateProjectMutation = useMutation({
    mutationFn: async ({
      projectId,
      name,
    }: {
      projectId: string
      name: string
    }) => {
      const response = await fetchClient(`/api/projects/${projectId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Failed to update project")
      }

      return response.json()
    },
    onMutate: async ({ projectId, name }) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: ["projects"] })
      await queryClient.cancelQueries({ queryKey: ["project", projectId] })

      // Snapshot the previous values
      const previousProjects = queryClient.getQueryData(["projects"])
      const previousProject = queryClient.getQueryData(["project", projectId])

      // Optimistically update projects list
      queryClient.setQueryData(["projects"], (old: Project[] | undefined) => {
        if (!old) return old
        return old.map((p: Project) =>
          p.id === projectId ? { ...p, name } : p
        )
      })

      // Optimistically update individual project
      queryClient.setQueryData(
        ["project", projectId],
        (old: Project | undefined) => {
          if (!old) return old
          return { ...old, name }
        }
      )

      // Return a context object with the snapshotted values
      return { previousProjects, previousProject, projectId }
    },
    onError: (err, variables, context) => {
      // If the mutation fails, use the context returned from onMutate to roll back
      if (context?.previousProjects) {
        queryClient.setQueryData(["projects"], context.previousProjects)
      }
      if (context?.previousProject) {
        queryClient.setQueryData(
          ["project", context.projectId],
          context.previousProject
        )
      }
    },
    onSettled: () => {
      // Always refetch after error or success to ensure we have the latest data
      queryClient.invalidateQueries({ queryKey: ["projects"] })
      queryClient.invalidateQueries({ queryKey: ["project", project.id] })
    },
  })

  const handleStartEditing = useCallback(() => {
    setIsEditing(true)
    setEditName(project.name || "")

    requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.focus()
        inputRef.current.select()
      }
    })
  }, [project.name])

  const handleSave = useCallback(async () => {
    if (editName.trim() !== project.name) {
      updateProjectMutation.mutate({
        projectId: project.id,
        name: editName.trim(),
      })
    }
    setIsEditing(false)
    setIsMenuOpen(false)
  }, [project.id, project.name, editName, updateProjectMutation])

  const handleCancel = useCallback(() => {
    setEditName(project.name || "")
    setIsEditing(false)
    setIsMenuOpen(false)
  }, [project.name])

  const handleMenuOpenChange = useCallback((open: boolean) => {
    setIsMenuOpen(open)
  }, [])

  const handleClickOutside = useCallback(() => {
    if (isEditing) {
      handleSave()
    }
  }, [isEditing, handleSave])

  useClickOutside(containerRef, handleClickOutside)

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setEditName(e.target.value)
    },
    []
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault()
        handleSave()
      } else if (e.key === "Escape") {
        e.preventDefault()
        handleCancel()
      }
    },
    [handleSave, handleCancel]
  )

  const handleContainerClick = useCallback(
    (e: React.MouseEvent) => {
      if (isEditing) {
        e.stopPropagation()
      }
    },
    [isEditing]
  )

  const handleSaveClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      handleSave()
    },
    [handleSave]
  )

  const handleCancelClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      handleCancel()
    },
    [handleCancel]
  )

  const handleLinkClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
  }, [])

  // Memoize computed values
  const isActive = useMemo(
    () => pathname.startsWith(`/p/${project.id}`) || isEditing || isMenuOpen,
    [pathname, project.id, isEditing, isMenuOpen]
  )

  const displayName = useMemo(
    () => project.name || "Untitled Project",
    [project.name]
  )

  const containerClassName = useMemo(
    () =>
      cn(
        "hover:bg-sidebar-accent hover:text-sidebar-foreground focus-within:bg-sidebar-accent focus-within:ring-ring group/project relative w-full rounded-lg transition-colors focus-within:ring-[3px] focus-within:ring-inset",
        isActive &&
          "bg-sidebar-accent hover:bg-sidebar-accent text-sidebar-foreground"
      ),
    [isActive]
  )

  const menuClassName = useMemo(
    () =>
      cn(
        "absolute top-0 right-1 flex h-full items-center justify-center opacity-0 transition-opacity group-hover/project:opacity-100 group-focus-within/project:opacity-100 pointer-coarse:opacity-100",
        isMobile && "opacity-100 group-hover/project:opacity-100"
      ),
    [isMobile]
  )

  return (
    <div
      className={containerClassName}
      onClick={handleContainerClick}
      ref={containerRef}
    >
      {isEditing ? (
        <div className="bg-sidebar-accent flex items-center rounded-md py-1 pr-1 pl-9">
          <FolderIcon
            size={16}
            className="text-sidebar-foreground/60 mr-2 flex-shrink-0"
          />
          <input
            ref={inputRef}
            value={editName}
            onChange={handleInputChange}
            className="text-sidebar-foreground max-h-full w-full bg-transparent text-sm focus:outline-none pointer-coarse:text-base"
            onKeyDown={handleKeyDown}
            aria-label="Project name"
            autoFocus
          />
          <div className="flex gap-0.5">
            <button
              onClick={handleSaveClick}
              className="hover:bg-secondary text-muted-foreground hover:text-primary flex size-7 items-center justify-center rounded-md p-1 ease-standard transition-colors duration-(--duration-hover) pointer-coarse:size-11"
              type="button"
              aria-label="Save name"
            >
              <Check size={16} weight="bold" />
            </button>
            <button
              onClick={handleCancelClick}
              className="hover:bg-secondary text-muted-foreground hover:text-primary flex size-7 items-center justify-center rounded-md p-1 ease-standard transition-colors duration-(--duration-hover) pointer-coarse:size-11"
              type="button"
              aria-label="Cancel rename"
            >
              <X size={16} weight="bold" />
            </button>
          </div>
        </div>
      ) : (
        <>
          <Link
            href={`/p/${project.id}`}
            className="block w-full rounded-lg outline-none"
            prefetch
            onClick={handleLinkClick}
          >
            <div
              className="text-sidebar-foreground/75 relative line-clamp-1 flex w-full items-center gap-2 mask-r-from-80% mask-r-to-85% py-2 pr-2 pl-9 text-sm text-ellipsis whitespace-nowrap"
              title={displayName}
            >
              <FolderIcon size={16} className="shrink-0" />
              {displayName}
            </div>
          </Link>

          <div className={menuClassName} key={project.id}>
            <SidebarProjectMenu
              project={project}
              onStartEditing={handleStartEditing}
              onMenuOpenChange={handleMenuOpenChange}
            />
          </div>
        </>
      )}
    </div>
  )
}
