"use client"

import { ButtonPlusMenu } from "@/app/components/chat-input/button-plus-menu"
import {
  clipboardImages,
  preparePastedImages,
} from "@/app/components/chat-input/clipboard-images"
import { ComposerDock } from "@/app/components/chat-input/composer-dock"
import { ComposerFooter } from "@/app/components/chat-input/composer-footer"
import { ComposerSendButton } from "@/app/components/chat-input/composer-send-button"
import {
  COMPOSER_ACTIONS,
  COMPOSER_SURFACE,
  COMPOSER_TEXTAREA,
} from "@/app/components/chat-input/composer-styles"
import { ReferenceItem } from "@/app/components/chat-input/file-items"
import { Suggestions } from "@/app/components/chat-input/suggestions"
import { useImprovePrompt } from "@/app/components/chat-input/use-improve-prompt"
import { OrlonAuthDialog } from "@/app/components/layout/account/orlon-auth-dialog"
import {
  HEADER_ACTIONS_POSITION,
  HeaderAction,
} from "@/app/components/layout/header-action"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { ErrorNotice } from "@/components/errors/error-notice"
import {
  PromptInput,
  PromptInputActions,
  PromptInputTextarea,
} from "@/components/prompt-kit/prompt-input"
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
import BlurText from "@/components/ui/blur-text"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import {
  imageApi,
  ImageError,
  imageSrc,
  type MadeImage,
} from "@/lib/create-image/api"
import { IMAGE_SUGGESTIONS } from "@/lib/create-image/suggestions"
import { normalizeError, type NormalizedError } from "@/lib/errors"
import { EASE_STANDARD } from "@/lib/motion"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useTermsAcceptance } from "@/lib/orlon/terms-provider"
import { cn, generateUUID } from "@/lib/utils"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Download,
  Expand,
  Images,
  Loader2,
  MoreHorizontal,
  Pencil,
  Share2,
  Trash2,
  WandSparkles,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useEffect, useRef, useState, type ClipboardEvent } from "react"

type TurnMedia = {
  /** What the message shows: the uploaded data URL or the library image. */
  src: string
  /** Your upload, Community Images or Your images. */
  source: string
  /** Kept for retry, so the composer can clear as soon as the message sends. */
  picture?: string
  pictureSmall?: string
  referenceId?: string
}

type Turn = {
  key: number
  prompt: string
  editing: boolean
  state: "running" | "done" | "error" | "stopped" | "signup"
  image?: MadeImage
  /** The picture that was used as the edit reference for this turn. */
  media?: TurnMedia
  message?: string
  /** Orlon's reason code, e.g. image_capacity. */
  code?: string
  /** The one normalized error rendered for this turn. */
  error?: NormalizedError
}

type SendMedia = {
  picture?: string | null
  pictureSmall?: string | null
  referenceId?: string | null
  pictureSource?: string
}

const ICON = { className: "size-4", strokeWidth: 1.8 } as const
/** Suggestion pills on the homepage: a lift and icon tint on hover. */
/** The edit model takes one JPEG of at most 1,000,000 bytes (the Orlon image service's limit). */
const REFERENCE_MAX_BYTES = 1_000_000
const LIBRARY_LIMIT = 6

/**
 * A picture becomes the JPEG data URL the edit model takes. A JPEG that already fits (judged by its
 * magic bytes, not its label) is sent untouched. Anything else is flattened onto white, since JPEG has
 * no transparency, and shrunk only as far as the size limit requires (≤ 1536px).
 */
async function toDataUrl(file: File, maxEdge = 1536): Promise<string> {
  const magic = new Uint8Array(await file.slice(0, 3).arrayBuffer())
  if (
    maxEdge >= 1536 &&
    magic[0] === 0xff &&
    magic[1] === 0xd8 &&
    magic[2] === 0xff &&
    file.size <= REFERENCE_MAX_BYTES
  ) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () =>
        resolve(
          String(reader.result).replace(/^data:[^,]*/, "data:image/jpeg;base64")
        )
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })
  }
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d")!
  let scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  try {
    for (let step = 0; step < 6; step++) {
      canvas.width = Math.round(bitmap.width * scale)
      canvas.height = Math.round(bitmap.height * scale)
      context.fillStyle = "#fff"
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.92, 0.85, 0.78]) {
        const url = canvas.toDataURL("image/jpeg", quality)
        // base64 carries 4 characters per 3 bytes
        if ((url.length - url.indexOf(",") - 1) * 0.75 <= REFERENCE_MAX_BYTES)
          return url
      }
      scale *= 0.8
    }
  } finally {
    bitmap.close()
  }
  throw new Error("That picture is too large.")
}

/** The <=480px copy FLUX.2 accepts as a reference. */
async function shrinkDataUrl(dataUrl: string): Promise<string> {
  const blob = await fetch(dataUrl).then((response) => response.blob())
  return toDataUrl(
    new File([blob], "reference.jpg", { type: blob.type || "image/jpeg" }),
    480
  )
}

const COMPOSER_TRANSITION = { duration: 0.22, ease: EASE_STANDARD }

function Composer({
  value,
  onValueChange,
  onSubmit,
  onStop,
  busy,
  placeholder,
  picture,
  pictureSource,
  onPicture,
  reference,
  onClearReference,
}: {
  value: string
  onValueChange: (v: string) => void
  onSubmit: () => void
  onStop: () => void
  busy: boolean
  placeholder: string
  picture: string | null
  pictureSource: string
  onPicture: (file: File | null) => void
  reference: MadeImage | null
  onClearReference: () => void
}) {
  const { improve, canImprove, isImproving } = useImprovePrompt(
    value,
    onValueChange,
    "image",
    busy
  )
  const canSend = value.trim().length > 0
  const src = picture ?? (reference ? imageSrc(reference) : null)
  const source = picture ? pictureSource : "Your images"

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (busy) return
    const images = clipboardImages(event.clipboardData)
    if (images.length === 0) return
    event.preventDefault()
    onPicture(preparePastedImages(images)[0] ?? null)
  }

  return (
    <div className="w-full">
      <PromptInput
        className={COMPOSER_SURFACE}
        value={value}
        onValueChange={onValueChange}
        onSubmit={() => (busy ? undefined : canSend && onSubmit())}
      >
        <AnimatePresence initial={false}>
          {src && (
            <motion.div
              key="reference"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={COMPOSER_TRANSITION}
              className="overflow-hidden px-3 pt-3"
            >
              <ReferenceItem
                src={src}
                title="Reference image"
                source={source}
                onRemove={() =>
                  picture ? onPicture(null) : onClearReference()
                }
              />
            </motion.div>
          )}
        </AnimatePresence>
        <PromptInputTextarea
          placeholder={placeholder}
          onPaste={handlePaste}
          className={cn(COMPOSER_TEXTAREA, src && "pt-2")}
        />
        <PromptInputActions className={COMPOSER_ACTIONS}>
          <div className="flex min-w-0 items-center gap-1.5">
            {/* The same "+" menu as chat: a picture to edit or remix, the
              camera on phones, and Improve prompt. */}
            <ButtonPlusMenu
              imagesOnly
              single
              disabled={busy}
              fileAccept="image/jpeg,image/png,image/webp"
              imageAccept="image/jpeg,image/png,image/webp"
              onFilesAdded={(files) => onPicture(files[0] ?? null)}
              onImprove={improve}
              canImprove={canImprove}
              isImproving={isImproving}
            />
            <AnimatePresence initial={false}>
              {src && (
                <motion.span
                  key="mode"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={COMPOSER_TRANSITION}
                  className="border-border/60 bg-muted text-foreground inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap"
                >
                  <WandSparkles
                    className="text-muted-foreground size-4"
                    strokeWidth={1.8}
                    aria-hidden
                  />
                  Remix image
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <ComposerSendButton
            canSend={canSend}
            generating={busy}
            sendLabel="Create image"
            stopLabel="Stop"
            onSend={onSubmit}
            onStop={onStop}
          />
        </PromptInputActions>
      </PromptInput>
    </div>
  )
}

/** The developing frame: fixed size, so nothing moves when the image lands. */
function Developing({ label }: { label: string }) {
  return (
    <div className="bg-muted/50 relative aspect-square w-full overflow-hidden rounded-2xl">
      <motion.div
        aria-hidden
        className="absolute inset-0 opacity-70"
        style={{
          background:
            "radial-gradient(40% 40% at 30% 30%, color-mix(in oklab, var(--foreground) 10%, transparent), transparent), radial-gradient(45% 45% at 70% 65%, color-mix(in oklab, var(--foreground) 8%, transparent), transparent)",
          filter: "blur(24px)",
        }}
        animate={{ rotate: [0, 360] }}
        transition={{ duration: 14, ease: "linear", repeat: Infinity }}
      />
      <div className="text-muted-foreground absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 p-4 text-xs">
        <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
        {label}
      </div>
    </div>
  )
}

function Reveal({ image, onOpen }: { image: MadeImage; onOpen: () => void }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="bg-muted/50 focus-visible:ring-ring relative block w-full overflow-hidden rounded-2xl outline-none focus-visible:ring-[3px]"
      aria-label="Open image"
    >
      {!loaded && <div className="aspect-square w-full" />}
      <motion.img
        src={imageSrc(image)}
        alt={image.title}
        onLoad={() => setLoaded(true)}
        initial={false}
        animate={
          loaded
            ? { opacity: 1, filter: "blur(0px)", scale: 1 }
            : { opacity: 0, filter: "blur(24px)", scale: 1.04 }
        }
        transition={{ duration: 0.7, ease: EASE_STANDARD }}
        className={cn("block w-full", !loaded && "absolute inset-0")}
      />
    </button>
  )
}

function ImageActions({
  image,
  onEdit,
  onShare,
  onOpen,
  signedIn,
}: {
  image: MadeImage
  onEdit: () => void
  onShare: () => void
  onOpen: () => void
  signedIn: boolean
}) {
  const action =
    "text-muted-foreground hover:text-foreground h-8 gap-1.5 rounded-full px-2.5 text-xs"
  return (
    <div className="flex flex-wrap items-center gap-0.5">
      <Button variant="ghost" size="sm" className={action} asChild>
        <a href={imageSrc(image)} download={`orlon-${image.id.slice(0, 8)}`}>
          <Download {...ICON} className="size-3.5" />
          Download
        </a>
      </Button>
      <Button variant="ghost" size="sm" className={action} onClick={onEdit}>
        <Pencil {...ICON} className="size-3.5" />
        Edit
      </Button>
      {signedIn && !image.fallback && (
        <Button variant="ghost" size="sm" className={action} onClick={onShare}>
          <Share2 {...ICON} className="size-3.5" />
          Share
        </Button>
      )}
      <Button variant="ghost" size="sm" className={action} onClick={onOpen}>
        <Expand {...ICON} className="size-3.5" />
        Open
      </Button>
    </div>
  )
}

export function CreateImageView() {
  const isMobile = useBreakpoint(768)
  const { account } = useOrlonAccount()
  const { acceptTerms } = useTermsAcceptance()
  const signedIn = account.state === "signedIn"
  const queryClient = useQueryClient()
  const [prompt, setPrompt] = useState("")
  const [picture, setPicture] = useState<string | null>(null)
  const [pictureSmall, setPictureSmall] = useState<string | null>(null)
  const [pictureSource, setPictureSource] = useState("Your upload")
  const [reference, setReference] = useState<MadeImage | null>(null)
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState<{
    controller: AbortController
    job: string
  } | null>(null)
  const [conversation, setConversation] = useState<string | null>(null)
  const [viewing, setViewing] = useState<MadeImage | null>(null)
  const [sharing, setSharing] = useState<MadeImage | null>(null)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const keyRef = useRef(0)
  const endRef = useRef<HTMLDivElement>(null)

  const library = useQuery({
    queryKey: ["image-library", signedIn],
    queryFn: imageApi.list,
    enabled: libraryOpen,
    staleTime: 15_000,
    retry: false,
  })

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" })
  }, [turns])

  // The library is a small shelf, not an archive. Keep the six newest and
  // quietly remove the rest once it is opened.
  const pruning = useRef(false)
  useEffect(() => {
    const items = library.data?.items
    if (!items || items.length <= LIBRARY_LIMIT || pruning.current) return
    const oldest = [...items]
      .sort((a, b) => b.created - a.created)
      .slice(LIBRARY_LIMIT)
    pruning.current = true
    void Promise.allSettled(oldest.map((image) => imageApi.remove(image.id)))
      .then((results) => {
        if (results.some((result) => result.status === "fulfilled")) {
          void queryClient.invalidateQueries({ queryKey: ["image-library"] })
        }
      })
      .finally(() => {
        pruning.current = false
      })
  }, [library.data, queryClient])

  // Remix from Community images: attach that picture to the composer.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("remix")
    if (!id) return
    window.history.replaceState(null, "", window.location.pathname)
    if (!/^[a-f0-9]{32}$/.test(id)) return
    fetch(`/api/orlon/gallery/${id}/image`)
      .then(async (response) => {
        if (!response.ok) throw new Error()
        const blob = await response.blob()
        const file = new File([blob], "remix", { type: blob.type })
        const [full, small] = await Promise.all([
          toDataUrl(file),
          toDataUrl(file, 480),
        ])
        return { full, small }
      })
      .then(({ full, small }) => {
        setReference(null)
        setPictureSource("Community Images")
        setPicture(full)
        setPictureSmall(small)
      })
      .catch(() =>
        toast({ title: "That picture couldn't be loaded.", status: "error" })
      )
  }, [])

  const update = (key: number, change: Partial<Turn>) =>
    setTurns((all) => all.map((t) => (t.key === key ? { ...t, ...change } : t)))

  const create = async (text: string, media?: SendMedia) => {
    const clean = text.trim()
    if (!clean || busy) return
    acceptTerms()
    const key = ++keyRef.current
    // A retry carries its own reference; a fresh send takes it from the
    // composer. Either way the picture belongs to the message, not the box.
    const sent = media ?? {
      picture,
      pictureSmall,
      referenceId: reference?.id ?? null,
      pictureSource,
    }
    const sentPicture = sent.picture ?? null
    const sentReferenceId = sent.referenceId ?? null
    let sentSmall = sent.pictureSmall ?? null
    if (sentPicture && !sentSmall) {
      sentSmall = await shrinkDataUrl(sentPicture).catch(() => null)
    }
    const sentMedia: TurnMedia | undefined = sentPicture
      ? {
          src: sentPicture,
          source: sent.pictureSource || "Your upload",
          picture: sentPicture,
          ...(sentSmall ? { pictureSmall: sentSmall } : {}),
        }
      : sentReferenceId
        ? {
            src: imageSrc(sentReferenceId),
            source: "Your images",
            referenceId: sentReferenceId,
          }
        : undefined
    setTurns((all) => [
      ...all,
      {
        key,
        prompt: clean,
        editing: Boolean(sentMedia),
        state: "running",
        ...(sentMedia ? { media: sentMedia } : {}),
      },
    ])
    setPrompt("")
    const controller = new AbortController()
    const job = generateUUID()
    setBusy({ controller, job })
    setPicture(null)
    setPictureSmall(null)
    setReference(null)
    try {
      const result = await imageApi.make(
        {
          prompt: clean,
          job,
          conversation_id: conversation,
          ...(sentPicture ? { image: sentPicture } : {}),
          ...(sentSmall ? { image_512: sentSmall } : {}),
          ...(sentReferenceId ? { reference_id: sentReferenceId } : {}),
        },
        controller.signal
      )
      if (result.conversation_id) setConversation(result.conversation_id)
      if (result.stopped) {
        update(key, { state: "stopped", message: "Stopped" })
        return
      }
      update(key, {
        state: "done",
        image: {
          id: result.id,
          title: result.title,
          created: result.created,
          ...(result.src ? { src: result.src } : {}),
          ...(result.fallback ? { fallback: true, model: result.model } : {}),
        },
      })
      void queryClient.invalidateQueries({ queryKey: ["image-library"] })
    } catch (error) {
      if (controller.signal.aborted) {
        update(key, { state: "stopped", message: "Stopped" })
        return
      }
      const err = error instanceof ImageError ? error : null
      const normalized = normalizeError({
        surface: "image",
        requestId: job,
        code: err?.code,
        status: err?.status,
        raw: error instanceof Error ? error.message : "",
      })
      if (err?.code === "guest_image_limit" || err?.status === 401) {
        update(key, {
          state: "signup",
          message:
            err.message || "Create a free account to keep making pictures.",
          error: {
            ...normalized,
            category: "auth",
            title: "Sign in to continue",
            message:
              err.message || "Create a free account to keep making pictures.",
            retry: false,
            action: "signin",
          },
        })
        return
      }
      update(key, {
        state: "error",
        code: err?.code,
        message: normalized.message,
        error: normalized,
      })
    } finally {
      setBusy((b) => (b?.job === job ? null : b))
    }
  }

  const retry = (turn: Turn) => {
    setTurns((all) => all.filter((t) => t.key !== turn.key))
    void create(
      turn.prompt,
      turn.media
        ? {
            picture: turn.media.picture,
            pictureSmall: turn.media.pictureSmall,
            referenceId: turn.media.referenceId,
            pictureSource: turn.media.source,
          }
        : { picture: null, referenceId: null }
    )
  }

  const stop = () => {
    if (!busy) return
    busy.controller.abort()
    void imageApi.stop(busy.job)
    setBusy(null)
  }

  const choosePicture = async (file: File | null) => {
    if (!file) {
      setPicture(null)
      setPictureSmall(null)
      return
    }
    try {
      const [full, small] = await Promise.all([
        toDataUrl(file),
        toDataUrl(file, 480),
      ])
      setPicture(full)
      setPictureSmall(small)
      setPictureSource("Your upload")
      setReference(null)
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? error.message
            : "That picture couldn't be read.",
        status: "error",
      })
    }
  }

  const removeImage = async (image: MadeImage) => {
    try {
      await imageApi.remove(image.id)
      queryClient.setQueryData<{ items: MadeImage[] } | undefined>(
        ["image-library", signedIn],
        (current) =>
          current
            ? {
                ...current,
                items: current.items.filter((item) => item.id !== image.id),
              }
            : current
      )
      toast({ title: "Image deleted.", status: "success" })
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? error.message
            : "Couldn't delete that image.",
        status: "error",
      })
    }
  }

  const share = async () => {
    const image = sharing
    setSharing(null)
    if (!image) return
    try {
      await imageApi.publish(image.id)
      toast({ title: "Shared to Community images", status: "success" })
      void queryClient.invalidateQueries({ queryKey: ["gallery"] })
    } catch (error) {
      toast({
        title:
          error instanceof Error ? error.message : "Couldn't share that image.",
        status: "error",
      })
    }
  }

  const editImage = (image: MadeImage) => {
    if (image.src) {
      setReference(null)
      setPicture(image.src)
      setPictureSource("Your images")
      setPictureSmall(null)
      void shrinkDataUrl(image.src)
        .then((small) => setPictureSmall(small))
        .catch(() => undefined)
    } else {
      setReference(image)
      setPicture(null)
      setPictureSmall(null)
    }
    setViewing(null)
    setLibraryOpen(false)
  }

  const started = turns.length > 0
  const composer = (
    <Composer
      value={prompt}
      onValueChange={setPrompt}
      onSubmit={() => create(prompt)}
      onStop={stop}
      busy={busy !== null}
      placeholder={
        reference || picture
          ? "Describe what you'd like to change..."
          : "Describe an image..."
      }
      picture={picture}
      pictureSource={pictureSource}
      onPicture={choosePicture}
      reference={reference}
      onClearReference={() => setReference(null)}
    />
  )

  const headerActions = signedIn ? (
    <div className={HEADER_ACTIONS_POSITION}>
      <HeaderAction
        icon={Images}
        label="Your images"
        onClick={() => setLibraryOpen(true)}
      />
    </div>
  ) : null

  return (
    <div className="@container/main relative flex h-full min-h-0 w-full flex-col overflow-hidden">
      {headerActions}
      <AnimatePresence mode="popLayout" initial={false}>
        {!started ? (
          <motion.div
            key="home"
            exit={{ opacity: 0, scale: 0.985 }}
            transition={{ duration: 0.2, ease: EASE_STANDARD }}
            className="flex min-h-0 flex-1 flex-col items-center justify-end overflow-y-auto md:justify-center"
          >
            <div
              aria-hidden
              className="bg-background pointer-events-none sticky top-0 z-10 -mb-[calc(var(--spacing-app-header)+env(safe-area-inset-top))] h-[calc(var(--spacing-app-header)+env(safe-area-inset-top))] shrink-0 mask-b-from-50% md:hidden"
            />
            <div className="pt-app-header flex min-h-0 w-full flex-1 items-center justify-center px-6 pb-[min(8vh,4rem)] md:flex-none md:px-0 md:pt-0 md:pb-0">
              <BlurText
                as="h1"
                text="What would you like to create?"
                trigger="load"
                effect="blur"
                animateBy="words"
                direction="top"
                delay={28}
                stepDuration={0.3}
                blur={8}
                distance={10}
                className="max-w-[22rem] justify-center text-center text-[22px] leading-8 font-medium tracking-tight text-balance max-md:transition-opacity max-md:duration-200 max-md:in-data-[keyboard=open]:opacity-0 max-md:in-data-[keyboard=open]:duration-0 min-[400px]:text-2xl md:mb-6 md:max-w-none md:text-2xl"
              />
            </div>
            <ComposerDock
              composer={composer}
              suggestions={
                <Suggestions
                  config={IMAGE_SUGGESTIONS}
                  value={prompt}
                  onValueChange={setPrompt}
                  onSuggestion={(s) => void create(s)}
                />
              }
            />
          </motion.div>
        ) : (
          <motion.div
            key="feed"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 overflow-y-auto">
              <ol className="mx-auto flex w-full max-w-[720px] flex-col gap-8 px-4 pt-[calc(var(--spacing-app-header)+env(safe-area-inset-top)+1rem)] pb-8 md:px-6">
                {turns.map((turn, i) => (
                  <motion.li
                    key={turn.key}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: EASE_STANDARD }}
                    className="flex flex-col gap-3"
                  >
                    {turn.media && (
                      <div className="ml-auto max-w-full">
                        <ReferenceItem
                          src={turn.media.src}
                          title="Reference image"
                          source={turn.media.source}
                        />
                      </div>
                    )}
                    <p className="bg-accent ml-auto max-w-[85%] rounded-3xl px-4 py-2.5 text-[15px] break-words">
                      {turn.prompt}
                    </p>
                    <div className="w-full max-w-[min(100%,480px)]">
                      {turn.state === "running" && (
                        <Developing
                          label={
                            turn.editing
                              ? "Editing the image"
                              : "Generating the image"
                          }
                        />
                      )}
                      {turn.state === "done" && turn.image && (
                        <div className="flex flex-col gap-1.5">
                          <Reveal
                            image={turn.image}
                            onOpen={() => setViewing(turn.image!)}
                          />
                          <ImageActions
                            image={turn.image}
                            signedIn={signedIn}
                            onEdit={() => editImage(turn.image!)}
                            onShare={() => setSharing(turn.image!)}
                            onOpen={() => setViewing(turn.image!)}
                          />
                        </div>
                      )}
                      {turn.state === "error" && turn.error && (
                        <ErrorNotice
                          error={turn.error}
                          onRetry={
                            turn.error.retry && i === turns.length - 1 && !busy
                              ? () => retry(turn)
                              : undefined
                          }
                          retrying={busy !== null}
                        />
                      )}
                      {turn.state === "stopped" && (
                        <p className="text-muted-foreground text-sm">Stopped</p>
                      )}
                      {turn.state === "signup" && turn.error && (
                        <ErrorNotice
                          error={turn.error}
                          action={
                            <Button
                              size="sm"
                              className="h-7 rounded-full px-3 text-xs"
                              onClick={() => setAuthOpen(true)}
                            >
                              Create a free account
                            </Button>
                          }
                        />
                      )}
                    </div>
                  </motion.li>
                ))}
              </ol>
              <div ref={endRef} />
            </div>
            <ComposerDock composer={composer} />
          </motion.div>
        )}
      </AnimatePresence>

      <ComposerFooter started={started} />

      <Viewer
        image={viewing}
        onClose={() => setViewing(null)}
        onEdit={editImage}
        onShare={(img) => setSharing(img)}
        signedIn={signedIn}
      />
      <Library
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        isMobile={isMobile}
        loading={library.isLoading}
        error={library.error instanceof Error ? library.error.message : null}
        items={[...(library.data?.items ?? [])]
          .sort((a, b) => b.created - a.created)
          .slice(0, LIBRARY_LIMIT)}
        signedIn={signedIn}
        onPick={(img) => setViewing(img)}
        onEdit={editImage}
        onShare={(img) => setSharing(img)}
        onDelete={removeImage}
      />
      <AlertDialog
        open={sharing !== null}
        onOpenChange={(o) => !o && setSharing(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Share to Community images?</AlertDialogTitle>
            <AlertDialogDescription>
              Anyone using Orlon will be able to see this image, with your name.
              You can remove it later from Orlon.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={share}>Share</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <OrlonAuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        initialMode="signup"
      />
    </div>
  )
}

function Viewer({
  image,
  onClose,
  onEdit,
  onShare,
  signedIn,
}: {
  image: MadeImage | null
  onClose: () => void
  onEdit: (img: MadeImage) => void
  onShare: (img: MadeImage) => void
  signedIn: boolean
}) {
  return (
    <Dialog open={image !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-[880px] flex-col gap-0 overflow-hidden p-0 sm:max-w-[880px]">
        {image && (
          <>
            <div className="grid min-h-0 flex-1 place-items-center bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element -- proxied private image */}
              <img
                src={imageSrc(image)}
                alt={image.title}
                className="max-h-[76dvh] w-auto max-w-full object-contain"
              />
            </div>
            <div className="flex flex-col gap-2 p-4">
              <DialogTitle className="line-clamp-2 text-sm leading-5 font-medium">
                {image.title}
              </DialogTitle>
              <DialogDescription className="sr-only">
                Your image
              </DialogDescription>
              <ImageActions
                image={image}
                signedIn={signedIn}
                onEdit={() => onEdit(image)}
                onShare={() => onShare(image)}
                onOpen={() =>
                  window.open(imageSrc(image), "_blank", "noreferrer")
                }
              />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Library({
  open,
  onOpenChange,
  isMobile,
  loading,
  error,
  items,
  signedIn,
  onPick,
  onEdit,
  onShare,
  onDelete,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  isMobile: boolean
  loading: boolean
  error: string | null
  items: MadeImage[]
  signedIn: boolean
  onPick: (img: MadeImage) => void
  onEdit: (img: MadeImage) => void
  onShare: (img: MadeImage) => void
  onDelete: (img: MadeImage) => Promise<void>
}) {
  const [deleting, setDeleting] = useState<MadeImage | null>(null)
  const body = (
    <div className="min-h-0 overflow-x-hidden overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:px-5 md:pb-5">
      {loading ? (
        <ul className="grid grid-cols-3 gap-2 md:grid-cols-4" aria-busy>
          {Array.from({ length: 8 }, (_, i) => (
            <li
              key={i}
              className="bg-muted aspect-square animate-pulse rounded-xl"
            />
          ))}
        </ul>
      ) : error ? (
        <p className="text-muted-foreground py-12 text-center text-sm">
          {error}
        </p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center py-14 text-center">
          <Images className="text-muted-icon mb-3 size-8" strokeWidth={1.4} />
          <p className="text-sm font-medium">No images yet</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Images you create are kept here.
          </p>
        </div>
      ) : (
        <ul className="grid min-w-0 grid-cols-3 gap-2 md:grid-cols-4">
          {items.map((img, i) => (
            <motion.li
              key={img.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: Math.min(i, 12) * 0.02 }}
              className="group/img relative min-w-0"
            >
              <button
                type="button"
                onClick={() => onPick(img)}
                className="bg-muted focus-visible:ring-ring block aspect-square w-full overflow-hidden rounded-xl outline-none focus-visible:ring-[3px]"
                aria-label={img.title}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- proxied private image */}
                <img
                  src={imageSrc(img)}
                  alt=""
                  loading="lazy"
                  className="ease-standard size-full object-cover transition-transform duration-500 group-hover/img:scale-105"
                />
              </button>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Options for ${img.title}`}
                    className="border-border/60 bg-background/85 text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-full border opacity-0 shadow-xs backdrop-blur-sm transition-[opacity,color] outline-none group-hover/img:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 max-md:opacity-100"
                  >
                    <MoreHorizontal className="size-4" strokeWidth={1.9} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  <DropdownMenuItem onSelect={() => onPick(img)}>
                    <Expand className="size-4" strokeWidth={1.8} />
                    Open
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onEdit(img)}>
                    <Pencil className="size-4" strokeWidth={1.8} />
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a
                      href={imageSrc(img)}
                      download={`orlon-${img.id.slice(0, 8)}`}
                    >
                      <Download className="size-4" strokeWidth={1.8} />
                      Download
                    </a>
                  </DropdownMenuItem>
                  {signedIn && !img.fallback && (
                    <DropdownMenuItem onSelect={() => onShare(img)}>
                      <Share2 className="size-4" strokeWidth={1.8} />
                      Share
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setDeleting(img)}
                  >
                    <Trash2 className="size-4" strokeWidth={1.8} />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  )
  return isMobile ? (
    <>
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[88dvh] overflow-hidden">
          <DrawerHeader className="px-4 pt-2 pb-3 text-left">
            <DrawerTitle className="text-base font-medium">
              Your images
            </DrawerTitle>
            <DrawerDescription className="text-xs">
              Everything you&apos;ve made in Create image.
            </DrawerDescription>
          </DrawerHeader>
          {body}
        </DrawerContent>
      </Drawer>
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(next) => !next && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this image?</AlertDialogTitle>
            <AlertDialogDescription>
              It will be removed from Your images. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = deleting
                setDeleting(null)
                if (target) void onDelete(target)
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  ) : (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[80dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[720px]">
          <DialogHeader className="px-5 pt-5 pb-4">
            <DialogTitle className="text-base font-medium">
              Your images
            </DialogTitle>
            <DialogDescription className="text-xs">
              Everything you&apos;ve made in Create image.
            </DialogDescription>
          </DialogHeader>
          {body}
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(next) => !next && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this image?</AlertDialogTitle>
            <AlertDialogDescription>
              It will be removed from Your images. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = deleting
                setDeleting(null)
                if (target) void onDelete(target)
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
