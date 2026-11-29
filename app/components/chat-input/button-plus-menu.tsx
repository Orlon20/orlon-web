"use client"

import { COMPOSER_CONTROL } from "@/app/components/chat-input/control-styles"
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { dismissKeyboard } from "@/lib/viewport"
import {
  Camera,
  FileArrowUp,
  ImageSquare,
  ImagesSquare,
  MagicWand,
  Plus,
} from "@phosphor-icons/react"
import { useRef } from "react"

type ButtonPlusMenuProps = {
  onFilesAdded: (files: File[]) => void
  fileAccept: string
  imageAccept: string
  onImprove: () => void
  canImprove: boolean
  isImproving: boolean
  /** Pictures only (Create image, Create 3D): hides "Upload files". */
  imagesOnly?: boolean
  disabled?: boolean
  /** Hands over one file at a time (Create's single reference picture). */
  single?: boolean
  onCreateImage?: () => void
  onImageLibrary?: () => void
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
}: ButtonPlusMenuProps) {
  const isMobile = useBreakpoint(768)
  const { triggerProps, onCloseAutoFocus } = useMenuFocusReturn()
  const filesInputRef = useRef<HTMLInputElement>(null)
  const imagesInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)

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
                variant="secondary"
                className={cn(COMPOSER_CONTROL, "size-9 p-0")}
                type="button"
                aria-label="Add files and tools"
                disabled={disabled}
              >
                <Plus className="size-[18px]" />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>Add files and tools</TooltipContent>
          <DropdownMenuContent
            align="start"
            side="top"
            sideOffset={4}
            onCloseAutoFocus={onCloseAutoFocus}
            className="w-52 p-1"
          >
            {onCreateImage && (
              <>
                <DropdownMenuItem className="gap-2 px-2 py-2" onSelect={onCreateImage}>
                  <MagicWand className="size-4" />
                  <span>{imagesOnly ? "Exit image mode" : "Create image"}</span>
                </DropdownMenuItem>
                <DropdownMenuItem className="gap-2 px-2 py-2" onSelect={onImageLibrary}>
                  <ImagesSquare className="size-4" />
                  <span>Your images</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            {!imagesOnly && (
              <DropdownMenuItem
                className="gap-2 px-2 py-2"
                onSelect={() => pick(filesInputRef)}
                data-icon-motion="upload"
              >
                <FileArrowUp className="size-4" />
                <span>Upload files</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              className="gap-2 px-2 py-2"
              onSelect={() => pick(imagesInputRef)}
              data-icon-motion="image-ph"
            >
              <ImageSquare className="size-4" />
              <span>{imagesOnly ? "Upload a picture" : "Upload images"}</span>
            </DropdownMenuItem>
            {isMobile && (
              <DropdownMenuItem
                className="gap-2 px-2 py-2"
                onSelect={() => pick(cameraInputRef)}
                data-icon-motion="camera"
              >
                <Camera className="size-4" />
                <span>Take photo</span>
              </DropdownMenuItem>
            )}
            {(canImprove || isImproving) && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="gap-2 px-2 py-2"
                  disabled={isImproving}
                  onSelect={onImprove}
                  data-icon-motion="improve"
                >
                  <MagicWand className={cn("size-4", isImproving && "animate-pulse")} />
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
