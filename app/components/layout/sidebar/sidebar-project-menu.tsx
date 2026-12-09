"use client"

import { DialogDeleteProject } from "@/app/components/layout/sidebar/dialog-delete-project"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DotsThree, PencilSimple, Trash } from "@phosphor-icons/react"
import { useState } from "react"

type Project = {
  id: string
  name: string
  user_id: string
  created_at: string
}

type SidebarProjectMenuProps = {
  project: Project
  onStartEditing: () => void
  onMenuOpenChange?: (open: boolean) => void
}

export function SidebarProjectMenu({
  project,
  onStartEditing,
  onMenuOpenChange,
}: SidebarProjectMenuProps) {
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const isMobile = useBreakpoint(768)
  // Controlled, so Rename and Delete close the menu before the edit or the
  // confirmation opens (see sidebar-item-menu.tsx).
  const [menuOpen, setMenuOpen] = useState(false)
  const changeMenu = (open: boolean) => {
    setMenuOpen(open)
    onMenuOpenChange?.(open)
  }

  return (
    <>
      <DropdownMenu
        // shadcn/ui / radix pointer-events-none issue
        modal={isMobile ? true : false}
        open={menuOpen}
        onOpenChange={changeMenu}
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="text-muted-icon hover:text-foreground focus-visible:text-foreground flex size-8 items-center justify-center rounded-md p-1 ease-standard transition-colors duration-(--duration-hover) outline-none max-md:size-11 pointer-coarse:size-11"
            onClick={(e) => e.stopPropagation()}
            aria-label={`Options for project ${project.name || "this project"}`}
          >
            <DotsThree className="size-4" weight="bold" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem
            className="cursor-pointer"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              changeMenu(false)
              onStartEditing()
            }}
          >
            <PencilSimple className="size-4" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive"
            variant="destructive"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              changeMenu(false)
              setIsDeleteDialogOpen(true)
            }}
          >
            <Trash className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DialogDeleteProject
        isOpen={isDeleteDialogOpen}
        setIsOpen={setIsDeleteDialogOpen}
        project={project}
      />
    </>
  )
}
