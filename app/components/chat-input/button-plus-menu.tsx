"use client"

import { AppLogo } from "@/app/components/integrations/app-logo"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { useMenuFocusReturn } from "@/app/hooks/use-menu-focus-return"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useIntegrations } from "@/lib/integrations/use-integrations"
import { cn } from "@/lib/utils"
import { dismissKeyboard } from "@/lib/viewport"
import {
  Blocks,
  Camera,
  FileUp,
  ImagePlus,
  Images,
  Plus,
  Sparkles,
} from "lucide-react"
import Link from "next/link"
import { useRef } from "react"

type ButtonPlusMenuProps = {
  onFilesAdded: (files: File[]) => void
  fileAccept: string
  imageAccept: string
  onImprove: () => void
  canImprove: boolean
  isImproving: boolean
  /** Pictures only (Create image, 3D Creator): hides "Upload files". */
  imagesOnly?: boolean
  disabled?: boolean
  /** Hands over one file at a time (Create's single reference picture). */
  single?: boolean
  onCreateImage?: () => void
  onImageLibrary?: () => void
  onApps?: () => void
  isAuthenticated?: boolean
}

export function ButtonPlusMenu({
  onFilesAdded,
  fileAccept,
  imageAccept,
  onImprove,
  canImprove,
  isImproving,
  imagesOnly = false,
  disabled = false,
  single = false,
  onCreateImage,
  onImageLibrary,
  onApps,
  isAuthenticated = false,
}: ButtonPlusMenuProps) {
  const isMobile = useBreakpoint(768)
  const { triggerProps, onCloseAutoFocus } = useMenuFocusReturn()
  const filesInputRef = useRef<HTMLInputElement>(null)
  const imagesInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const integrations = useIntegrations()
  const installedApps =
    onApps && isAuthenticated && integrations.query.data?.configured !== false
      ? (integrations.query.data?.connected ?? [])
      : []

  const pick = (input: React.RefObject<HTMLInputElement | null>) => {
    dismissKeyboard()
    input.current?.click()
  }

  const handleInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files?.length) {
      onFilesAdded(Array.from(event.target.files))
    }
    event.target.value = ""
  }

  return (
    <>
      <input
        ref={filesInputRef}
        type="file"
        className="hidden"
        multiple
        accept={fileAccept}
        onChange={handleInput}
        aria-hidden
      />
      <input
        ref={imagesInputRef}
        type="file"
        className="hidden"
        multiple={!single}
        accept={imageAccept}
        onChange={handleInput}
        aria-hidden
      />
      <input
        ref={cameraInputRef}
        type="file"
        className="hidden"
        accept="image/*"
        capture="environment"
        onChange={handleInput}
        aria-hidden
      />

      <Tooltip>
        <DropdownMenu onOpenChange={(open) => open && dismissKeyboard()}>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild {...triggerProps}>
              <Button
                size="sm"
                variant="ghost"
                className="text-foreground/75 hover:bg-(--chip-hover) hover:text-foreground size-9 rounded-full bg-black/[0.022] p-0 dark:bg-white/[0.03] dark:hover:bg-white/[0.075]"
                type="button"
                aria-label="Add files and tools"
                disabled={disabled}
              >
                <Plus className="size-4" strokeWidth={1.9} />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>Add files and tools</TooltipContent>
          <DropdownMenuContent
            align="start"
            side="top"
            sideOffset={10}
            onCloseAutoFocus={onCloseAutoFocus}
            className="w-56 min-w-48 rounded-2xl p-1.5"
          >
            {onCreateImage && (
              <>
                <DropdownMenuItem
                  className="gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] max-md:min-h-11 pointer-coarse:min-h-11"
                  onSelect={onCreateImage}
                >
                  <Sparkles className="size-4" strokeWidth={1.8} />
                  <span>{imagesOnly ? "Exit image mode" : "Create image"}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-1" />
              </>
            )}
            {!imagesOnly && (
              <DropdownMenuItem
                className="gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] max-md:min-h-11 pointer-coarse:min-h-11"
                onSelect={() => pick(filesInputRef)}
                data-icon-motion="upload"
              >
                <FileUp className="size-4" strokeWidth={1.8} />
                <span>Upload files</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              className="gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] max-md:min-h-11 pointer-coarse:min-h-11"
              onSelect={() => pick(imagesInputRef)}
              data-icon-motion="image-ph"
            >
              <ImagePlus className="size-4" strokeWidth={1.8} />
              <span>{imagesOnly ? "Upload a picture" : "Upload images"}</span>
            </DropdownMenuItem>
            {isMobile && (
              <DropdownMenuItem
                className="gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] max-md:min-h-11 pointer-coarse:min-h-11"
                onSelect={() => pick(cameraInputRef)}
                data-icon-motion="camera"
              >
                <Camera className="size-4" strokeWidth={1.8} />
                <span>Take photo</span>
              </DropdownMenuItem>
            )}
            {onImageLibrary && (
              <>
                <DropdownMenuSeparator className="my-1" />
                <DropdownMenuItem
                  className="gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] max-md:min-h-11 pointer-coarse:min-h-11"
                  onSelect={onImageLibrary}
                >
                  <Images className="size-4" strokeWidth={1.8} />
                  <span>Your images</span>
                </DropdownMenuItem>
              </>
            )}
            {onApps && (
              <>
                <DropdownMenuSeparator className="my-1" />
                {installedApps.length > 0 && (
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="text-muted-foreground px-2.5 text-xs font-normal">Available in chat</DropdownMenuLabel>
                      {installedApps.map((app) => (
                        <DropdownMenuCheckboxItem
                          key={app.id}
                          checked={app.enabled}
                          disabled={integrations.toggle.isPending}
                          onSelect={(event) => event.preventDefault()}
                          onCheckedChange={(enabled) => integrations.toggle.mutate(
                            { slug: app.toolkitSlug, enabled },
                            { onError: () => toast({ title: `Couldn’t update ${app.name}`, description: "Try again in a moment.", status: "error" }) }
                          )}
                          className="min-h-9 gap-2 rounded-xl text-[13.5px] pointer-coarse:min-h-11"
                        >
                          <AppLogo name={app.name} logo={app.logo} size="sm" />
                          <span className="truncate">{app.name}</span>
                        </DropdownMenuCheckboxItem>
                      ))}
                  </DropdownMenuGroup>
                )}
                <DropdownMenuItem asChild className="gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] max-md:min-h-11 pointer-coarse:min-h-11">
                  <Link href="/apps">
                    <Blocks className="size-4" strokeWidth={1.8} />
                    <span>{installedApps.length > 0 ? "Manage apps" : "Apps"}</span>
                  </Link>
                </DropdownMenuItem>
              </>
            )}
            {(canImprove || isImproving) && (
              <>
                <DropdownMenuSeparator className="my-1" />
                <DropdownMenuItem
                  className="gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] max-md:min-h-11 pointer-coarse:min-h-11"
                  disabled={isImproving}
                  onSelect={onImprove}
                  data-icon-motion="improve"
                >
                  <Sparkles
                    className={cn("size-4", isImproving && "animate-pulse")}
                    strokeWidth={1.8}
                  />
                  <span>Improve prompt</span>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </Tooltip>
    </>
  )
}
