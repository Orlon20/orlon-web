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
  Share2,
  Trash2,
} from "lucide-react"
import { useState } from "react"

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
  const [action, setAction] = useState<{
    image: MadeImage
    type: "share" | "delete"
  } | null>(null)

  const confirm = async () => {
    if (!action) return
    try {
      if (action.type === "share") {
        await imageApi.publish(action.image.id)
        toast({ title: "Shared to Community images", status: "success" })
      } else {
        await imageApi.remove(action.image.id)
        await client.invalidateQueries({ queryKey: ["image-library"] })
      }
    } catch (error) {
      toast({
        title:
          error instanceof Error ? error.message : "That image action failed.",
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
              Open, download, or reuse a picture in chat.
            </DialogDescription>
          </DialogHeader>
          {library.isPending ? (
            <p
              className="text-muted-foreground py-8 text-center text-sm"
              role="status"
            >
              Loading images…
            </p>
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
              No images yet
            </div>
          ) : (
            <ul className="grid min-h-0 grid-cols-2 gap-2.5 overflow-y-auto p-1 sm:grid-cols-4">
              {library.data.items.map((image) => (
                <li key={image.id} className="group relative min-w-0">
                  <a
                    href={imageSrc(image)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open ${image.title}`}
                    className="bg-muted focus-visible:ring-ring block aspect-square overflow-hidden rounded-xl outline-none focus-visible:ring-[3px]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
                    <img
                      src={imageSrc(image)}
                      alt={image.title}
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  </a>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        className="absolute top-1.5 right-1.5 size-8 rounded-full pointer-coarse:size-11"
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
                          download={`orlon-${image.id.slice(0, 8)}`}
                        >
                          <Download /> Download
                        </a>
                      </DropdownMenuItem>
                      {signedIn && !image.fallback && (
                        <>
                          <DropdownMenuItem
                            onSelect={() => setAction({ image, type: "share" })}
                          >
                            <Share2 /> Share to community
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() =>
                              setAction({ image, type: "delete" })
                            }
                          >
                            <Trash2 /> Delete
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={action !== null}
        onOpenChange={(open) => !open && setAction(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {action?.type === "share"
                ? "Share this image?"
                : "Delete this image?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {action?.type === "share"
                ? "The image will be public in the community gallery."
                : "The image will be removed from Your images."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirm()}>
              {action?.type === "share" ? "Share" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
