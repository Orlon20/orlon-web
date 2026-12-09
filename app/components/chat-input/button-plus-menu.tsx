"use client"

import { AppLogo } from "@/app/components/integrations/app-logo"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { useMenuFocusReturn } from "@/app/hooks/use-menu-focus-return"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SquishSwitch } from "@/components/ui/squish-switch"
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
  const integrations = useIntegrations("")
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
                className="text-foreground/75 hover:bg-(--chip-hover) hover:text-foreground size-9 rounded-full bg-black/[0.022] p-0 md:size-10 dark:bg-white/[0.03] dark:hover:bg-white/[0.075]"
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
                {installedApps.length > 0 ? (
                  <div
                    className="px-1 py-1"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="mb-1 flex items-center justify-between px-1.5">
                      <span className="text-muted-foreground text-[11px] font-medium">
                        Installed apps
                      </span>
                      <Link
                        href="/apps"
                        onClick={() => onApps()}
                        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center rounded-full px-2 text-[11px] font-medium transition-colors outline-none focus-visible:ring-[3px]"
                      >
                        Manage
                      </Link>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {installedApps.map((app) => (
                        <div
                          key={app.id}
                          className="hover:bg-accent/60 flex min-h-11 items-center justify-between gap-2 rounded-xl px-1.5 py-1.5"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <AppLogo name={app.name} logo={app.logo} size="sm" />
                            <span className="truncate text-[13px] font-medium">
                              {app.name}
                            </span>
                          </div>
                          <SquishSwitch
                            checked={app.enabled}
                            disabled={integrations.toggle.isPending}
                            ariaLabel={`Enable ${app.name}`}
                            onChange={(enabled) =>
                              integrations.toggle.mutate({
                                slug: app.toolkitSlug,
                                enabled,
                              })
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <DropdownMenuItem asChild className="gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] max-md:min-h-11 pointer-coarse:min-h-11">
                    <Link href="/apps" onClick={onApps}>
                      <Blocks className="size-4" strokeWidth={1.8} />
                      <span>Apps</span>
                    </Link>
                  </DropdownMenuItem>
                )}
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
