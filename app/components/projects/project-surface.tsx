"use client"

import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer"
import { cn } from "@/lib/utils"
import type { ReactNode } from "react"

/**
 * The project surfaces' shell: a centred dialog on desktop, a bottom sheet
 * on phones, with the same header, body and footer in both.
 */
export function ProjectSurface({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  className?: string
}) {
  const isMobile = useBreakpoint(768)

  const header = (
    Title: typeof DialogTitle,
    Description: typeof DialogDescription
  ) => (
    <div className="flex flex-col gap-1 px-5 pt-5 md:px-6 md:pt-6">
      <Title className="text-[17px] leading-6 font-semibold tracking-tight">
        {title}
      </Title>
      <Description
        className={cn(
          "text-muted-foreground text-[0.875rem] leading-5",
          !description && "sr-only"
        )}
      >
        {description || title}
      </Description>
    </div>
  )

  const body = (
    <div
      className={cn(
        "min-h-0 flex-1 overflow-y-auto px-5 py-4 md:px-6",
        className
      )}
    >
      {children}
    </div>
  )

  const foot = footer && (
    <div className="border-border/60 flex items-center justify-end gap-2 border-t px-5 py-3.5 max-md:pb-[calc(0.875rem+env(safe-area-inset-bottom))] md:px-6">
      {footer}
    </div>
  )

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[88dvh]">
          {header(DrawerTitle, DrawerDescription)}
          {body}
          {foot ?? <div className="h-[env(safe-area-inset-bottom)]" />}
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hasCloseButton={false}
        className="flex max-h-[min(640px,86dvh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[440px]"
      >
        {header(DialogTitle, DialogDescription)}
        {body}
        {foot}
      </DialogContent>
    </Dialog>
  )
}

/** Footer buttons shared by the project surfaces. */
export const SURFACE_SECONDARY =
  "text-foreground/85 hover:bg-accent hover:text-foreground ease-standard inline-flex h-9 items-center justify-center rounded-full px-4 text-sm transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-ring max-md:h-11 pointer-coarse:h-11 max-md:px-5"
export const SURFACE_PRIMARY =
  "bg-foreground text-background hover:bg-foreground/90 ease-standard inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-medium transition-[background-color,opacity] duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 max-md:h-11 pointer-coarse:h-11 max-md:px-5"
