"use client"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { ImageViewer, type ViewerImage } from "@/app/components/images/image-viewer"
import { downloadNameOf } from "@/app/components/images/share-image"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import { imageApi, imageSrc, type MadeImage } from "@/lib/create-image/api"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Download,
  Images,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react"
import { useMemo, useState } from "react"
import { FadeImage } from "./attachment-images"

export function ImageLibrary({
  onClose,
  onEdit,
}: {
  onClose: () => void
  onEdit: (image: MadeImage) => void
}) {
  const { account } = useOrlonAccount()
  const signedIn = account.state === "signedIn"
  const client = useQueryClient()
  const library = useQuery({
    queryKey: ["image-library", signedIn ? account.user.username : null],
    queryFn: imageApi.list,
  })
  const items = library.data?.items
  const [viewing, setViewing] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<MadeImage | null>(null)
  const viewable = useMemo<ViewerImage[]>(
    () =>
      (items ?? []).map((image) => ({
        key: image.id,
        src: imageSrc(image),
        title: image.title,
        // Pictures from the backup service can't join the gallery.
        galleryId: image.fallback ? undefined : image.id,
      })),
    [items]
  )
  const open = viewing === null ? undefined : items?.[viewing]

  const remove = async () => {
    if (!deleting) return
    try {
      await imageApi.remove(deleting.id)
      setViewing(null)
      await client.invalidateQueries({ queryKey: ["image-library"] })
    } catch (error) {
      toast({
        title:
          error instanceof Error ? error.message : "That image couldn't be deleted.",
        status: "error",
      })
    }
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="flex max-h-[85dvh] flex-col gap-4 overflow-hidden p-4 sm:max-w-[720px] sm:p-6">
          <DialogHeader className="pr-7 text-left">
            <DialogTitle>Your images</DialogTitle>
            <DialogDescription>
              Tap a picture to see it full size, share it or add it to the gallery.
            </DialogDescription>
          </DialogHeader>
          {library.isPending ? (
            <div
              role="status"
              aria-label="Loading images"
              className="grid grid-cols-2 gap-2.5 p-1 sm:grid-cols-4"
            >
              {Array.from({ length: 8 }, (_, index) => (
                <span
                  key={index}
                  className="bg-muted skeleton-in aspect-square rounded-xl"
                  style={{ animationDelay: `${index * 40}ms` }}
                />
              ))}
            </div>
          ) : library.isError ? (
            <div className="flex flex-col items-center gap-3 py-8">
              <p className="text-muted-foreground text-center text-sm">
                Your images couldn’t load.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void library.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : !library.data?.items?.length ? (
            <div className="text-muted-foreground flex flex-col items-center gap-2 py-8 text-sm">
              <Images className="size-6" strokeWidth={1.8} aria-hidden />
              <p className="text-foreground font-medium">No images yet</p>
              <p className="text-center">Ask Orlon to make a picture and it will be kept here.</p>
            </div>
          ) : (
            <ul className="grid min-h-0 grid-cols-2 gap-2.5 overflow-y-auto p-1 sm:grid-cols-4">
              {library.data.items.map((image, index) => (
                <li key={image.id} className="group relative min-w-0">
                  <button
                    type="button"
                    onClick={() => setViewing(index)}
                    aria-label={`Open ${image.title}`}
                    className="bg-muted focus-visible:ring-ring ease-standard block aspect-square w-full cursor-zoom-in overflow-hidden rounded-xl outline-none transition-[scale] duration-(--duration-hover) focus-visible:ring-[3px] active:scale-[0.98]"
                  >
                    <FadeImage
                      src={imageSrc(image)}
                      alt=""
                      lazy
                      className="size-full object-cover"
                    />
                  </button>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        className="absolute top-1.5 right-1.5 size-8 rounded-full opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 pointer-coarse:hidden"
                        aria-label={`Options for ${image.title}`}
                      >
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {!image.fallback && (
                        <DropdownMenuItem onSelect={() => onEdit(image)}>
                          <Pencil /> Edit in chat
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem asChild>
                        <a
                          href={imageSrc(image)}
                          download={downloadNameOf({ src: imageSrc(image), galleryId: image.id })}
                        >
                          <Download /> Download
                        </a>
                      </DropdownMenuItem>
                      {signedIn && !image.fallback && (
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => setDeleting(image)}
                        >
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
      <ImageViewer
        images={viewable}
        index={viewing}
        onIndex={setViewing}
        onClose={() => setViewing(null)}
        onEdit={open && !open.fallback ? () => onEdit(open) : undefined}
        onDelete={
          open && signedIn && !open.fallback ? () => setDeleting(open) : undefined
        }
      />
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(next) => !next && setDeleting(null)}
      >
        <AlertDialogContent className="sm:max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this image?</AlertDialogTitle>
            <AlertDialogDescription>
              It will be removed from Your images. A copy already in the gallery
              stays there.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void remove()}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
