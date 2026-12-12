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
import { toast } from "@/components/ui/toast"
import { imageApi } from "@/lib/create-image/api"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useQueryClient } from "@tanstack/react-query"
import { Check, GalleryVerticalEnd, LoaderCircle } from "lucide-react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { useState, useSyncExternalStore } from "react"

const OrlonAuthDialog = dynamic(
  () =>
    import("@/app/components/layout/account/orlon-auth-dialog").then(
      (mod) => mod.OrlonAuthDialog
    ),
  { ssr: false }
)

// Pictures added since the page opened, shared by every button for the picture.
const added = new Set<string>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/**
 * Puts one of the person's own pictures in the public gallery. It always asks
 * first, because the picture becomes visible to everyone. Guests get the
 * sign-in window instead.
 */
export function AddToGallery({
  id,
  src,
  title,
  className,
  iconOnly = false,
}: {
  id: string
  src: string
  title: string
  className?: string
  iconOnly?: boolean
}) {
  const { account } = useOrlonAccount()
  const client = useQueryClient()
  const router = useRouter()
  const [asking, setAsking] = useState(false)
  const [signingIn, setSigningIn] = useState(false)
  const [busy, setBusy] = useState(false)
  const done = useSyncExternalStore(
    subscribe,
    () => added.has(id),
    () => false
  )

  const publish = async () => {
    setBusy(true)
    try {
      await imageApi.publish(id)
      added.add(id)
      listeners.forEach((listener) => listener())
      void client.invalidateQueries({ queryKey: ["gallery"] })
      toast({
        title: "Added to the gallery",
        status: "success",
        button: { label: "View", onClick: () => router.push("/create/community") },
      })
    } catch (error) {
      toast({
        title: "Couldn't add it to the gallery",
        description: error instanceof Error ? error.message : "Try again in a moment.",
        status: "error",
      })
    } finally {
      setBusy(false)
    }
  }

  const Icon = busy ? LoaderCircle : done ? Check : GalleryVerticalEnd
  const label = done ? "In the gallery" : busy ? "Adding…" : "Add to gallery"

  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={iconOnly ? label : undefined}
        title={iconOnly ? label : undefined}
        aria-busy={busy}
        disabled={busy || done}
        onClick={() =>
          account.state === "signedIn" ? setAsking(true) : setSigningIn(true)
        }
      >
        <Icon
          aria-hidden
          className={busy ? "size-4 animate-spin motion-reduce:animate-none" : "size-4"}
          strokeWidth={1.8}
        />
        {!iconOnly && <span>{label}</span>}
      </button>

      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent className="gap-5 sm:max-w-sm">
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
            <img src={src} alt="" loading="lazy" decoding="async" className="bg-muted size-20 shrink-0 rounded-xl object-cover" />
            <AlertDialogHeader className="min-w-0 text-left">
              <AlertDialogTitle>Add to the gallery?</AlertDialogTitle>
              <AlertDialogDescription className="line-clamp-2 break-words">
                {title}
              </AlertDialogDescription>
            </AlertDialogHeader>
          </div>
          <p className="text-muted-foreground text-sm">
            Everyone will see this picture, its title and your name. Your chat stays private.
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => void publish()}
            >
              Add to gallery
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {signingIn && (
        <OrlonAuthDialog open onOpenChange={setSigningIn} initialMode="login" />
      )}
    </>
  )
}
