"use client"

import { ComposerDock } from "@/app/components/chat-input/composer-dock"
import { ComposerFooter } from "@/app/components/chat-input/composer-footer"
import {
  COMPOSER_WELCOME_HEADING,
  COMPOSER_WELCOME_LAYOUT,
} from "@/app/components/chat-input/composer-styles"
import { Suggestions } from "@/app/components/chat-input/suggestions"
import { AdultConfirm } from "@/app/components/chat/adult-confirm"
import { OrlonAuthDialog } from "@/app/components/layout/account/orlon-auth-dialog"
import {
  HEADER_ACTIONS_POSITION,
  HeaderAction,
} from "@/app/components/layout/header-action"
import { useBreakpoint } from "@/app/hooks/use-breakpoint"
import { GreetingMascotStage } from "@/app/components/chat/greeting-mascot"
import { useSidebar } from "@/components/ui/sidebar"
import { useEdgeSwipeOpen } from "@/components/ui/use-drawer-swipe"
import { ErrorNotice } from "@/components/errors/error-notice"
import { type MascotMood } from "@/components/icons/orlon-mascot"
import { GreetingReveal } from "@/components/ui/greeting-reveal"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toast"
import { MODEL_DEFAULT } from "@/lib/config"
import {
  create3dApi,
  Create3DError,
  saveFile,
  streamBuild,
  type BuildEvent,
} from "@/lib/create3d/api"
import type { ExportKind, Viewport } from "@/lib/create3d/engine"
import { ART_TO_3D_STORAGE_KEY } from "@/lib/create-art/presets"
import { INLINE_CREATOR_STORAGE_KEY, parseInlineModel3D } from "@/lib/create3d/inspect"
import { createShapePreset, SHAPE_PRESETS, type ShapeCategory } from "@/lib/create3d/shapes"
import { CREATE3D_SUGGESTIONS } from "@/lib/create3d/suggestions"
import {
  libraryQueryKey,
  type Library,
  type Model3D,
  type Part,
} from "@/lib/create3d/types"
import { normalizeError, type NormalizedError } from "@/lib/errors"
import { useModel } from "@/lib/model-store/provider"
import { EASE_STANDARD } from "@/lib/motion"
import { isAdultConfirmed } from "@/lib/orlon/adult"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { useTermsAcceptance } from "@/lib/orlon/terms-provider"
import { useSaveSnapshot, useSnapshot } from "@/lib/query-snapshot"
import { useThinkingEffort } from "@/lib/thinking-effort/store"
import { useDevicePreference } from "@/lib/user-preference-store/device"
import { cn, generateUUID } from "@/lib/utils"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Check,
  ChevronDown,
  History,
  LibraryBig,
  Loader2,
  Plus,
  Shapes,
} from "lucide-react"
import { EXPORTS } from "@/lib/create3d/finishes"
import { AnimatePresence, motion } from "motion/react"
import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Create3DComposer } from "./composer"
import { LibraryDialog } from "./library"
import { PartPanel } from "./part-panel"

const Stage = dynamic(() => import("./stage").then((m) => m.Stage), {
  ssr: false,
})

type Turn = {
  id: number
  prompt: string
  picture: boolean
  modelId: string
  state: "running" | "done" | "error" | "stopped"
  /** What the worker is really doing; only from stream events. */
  activity: string
  note?: string
  result?: string
  /** The one normalized failure rendered for this build. */
  error?: NormalizedError
}

const AUTO = MODEL_DEFAULT // default 3D model (no Auto routing)
const PANEL_KEY = "create3d-panel-width"
const INACTIVITY_SLEEP_MS = 28_000

/** A picture becomes the JPEG the worker accepts (≤1.5 MB, longest side 1024). */
async function toJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const q of [0.86, 0.74, 0.6]) {
    const url = canvas.toDataURL("image/jpeg", q)
    if (url.length <= 1_400_000) return url
  }
  throw new Error("That picture is too large.")
}

// Phones: controls that float on the viewer, like its toolbar.
const GLASS_BUTTON =
  "bg-popover/85 border-border/60 shadow-elevated text-foreground/90 hover:text-foreground active:scale-95 ease-standard grid size-11 place-items-center rounded-full border backdrop-blur-xl transition-[color,scale] duration-(--duration-hover) outline-none focus-visible:ring-[3px] focus-visible:ring-ring"

export type BuildMode = "fast" | "balanced" | "high"
const MODE_KEY = "orlon:create3d:mode"

const STUDIO_THUMB = "orlon:create3d:studio-thumb"
function hasStudioThumb(id: string) {
  try {
    return (
      JSON.parse(localStorage.getItem(STUDIO_THUMB) || "[]") as string[]
    ).includes(id)
  } catch {
    return true // storage unavailable: don't re-save on every open
  }
}
function markStudioThumb(id: string) {
  try {
    const list = JSON.parse(
      localStorage.getItem(STUDIO_THUMB) || "[]"
    ) as string[]
    if (!list.includes(id))
      localStorage.setItem(
        STUDIO_THUMB,
        JSON.stringify([...list, id].slice(-500))
      )
  } catch {
    /* not remembered: at worst it's refreshed again */
  }
}

export function Create3DView() {
  const isMobile = useBreakpoint(768)
  const { openMobile, setOpenMobile } = useSidebar()
  // The page's own width decides the layout, not the window's: with the
  // sidebar open on a mid-size screen there may not be room for the side
  // panel and a usable viewer, so it stacks like on a phone.
  const roomRef = useRef<HTMLDivElement>(null)
  const [cramped, setCramped] = useState(false)
  useEffect(() => {
    const el = roomRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setCramped(el.clientWidth < 720))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const stacked = isMobile || cramped
  const [activityTick, setActivityTick] = useState(0)
  const [sleptForKey, setSleptForKey] = useState<string | null>(null)
  const noteComposerActivity = useCallback(() => {
    setActivityTick((tick) => tick + 1)
  }, [])
  const { account } = useOrlonAccount()
  const { acceptTerms } = useTermsAcceptance()
  const signedIn = account.state === "signedIn"
  const signedInUsername =
    account.state === "signedIn" ? account.user.username : null
  const queryClient = useQueryClient()
  const effort = useThinkingEffort()
  const [stageGrid] = useDevicePreference("stage-grid")
  const { models } = useModel()

  const [prompt, setPrompt] = useState("")
  const [picture, setPicture] = useState<string | null>(null)
  const [modelId, setModelId] = useState(AUTO)
  // Uncensored models are adult-only, here as in chat: the 18+ confirmation is
  // asked the moment one is chosen, and the server needs it with every build.
  const chosenModel = models.find((m) => m.id === modelId)
  const adultFlag = (id: string) =>
    models.find((m) => m.id === id)?.uncensored && isAdultConfirmed() ? { adult: true } : {}
  // Fast: one pass. Balanced (default): one pass, then the AI checks renders
  // of its own build and fixes what's off. High: a high quality build, then
  // the same check. Remembered on this device.
  const [buildMode, setBuildMode] = useState<BuildMode>("balanced")
  useEffect(() => {
    try {
      const saved = localStorage.getItem(MODE_KEY)
      if (saved === "fast" || saved === "balanced" || saved === "high")
        setBuildMode(saved)
    } catch {
      /* default stays */
    }
  }, [])
  const chooseMode = (next: BuildMode) => {
    setBuildMode(next)
    try {
      localStorage.setItem(MODE_KEY, next)
    } catch {
      /* not remembered */
    }
  }
  const quality: "draft" | "high" = buildMode === "high" ? "high" : "draft"
  const [model, setModel] = useState<Model3D | null>(null)
  const [versions, setVersions] = useState<Model3D[]>([])
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState<AbortController | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [expanded, setExpanded] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [panel, setPanel] = useState(380)
  // Remember the chosen conversation width; restore it after mount so the
  // server render and first client render match.
  useEffect(() => {
    const saved = Number(window.localStorage.getItem(PANEL_KEY))
    if (saved >= 300 && saved <= 560) setPanel(saved)
  }, [])
  useEffect(() => {
    window.localStorage.setItem(PANEL_KEY, String(panel))
  }, [panel])
  const viewport = useRef<Viewport | null>(null)
  const pending = useRef<(() => void) | null>(null)
  const turnId = useRef(0)
  const modelRef = useRef<Model3D | null>(null)

  // "Low poly" in the description: faceted on purpose (flat shading, few
  // segments). Everything else gets the full smooth, detailed look.
  const lowPoly = /\blow[\s-]?poly\b/i.test(model?.prompt ?? "")
  // Kept in a ref so a viewer that mounts later picks it up too.
  const styleRef = useRef<"default" | "lowpoly">("default")
  useEffect(() => {
    styleRef.current = lowPoly ? "lowpoly" : "default"
    viewport.current?.setStyle(styleRef.current)
  }, [lowPoly])

  modelRef.current = model

  // Development only: ?fixture=1 opens a local sample model, so the viewer
  // can be checked without a paid generation. Compiled out of production.
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return
    if (!new URLSearchParams(location.search).has("fixture")) return
    void import("@/lib/create3d/fixture").then(({ fixtureModel }) => {
      const FIXTURE_MODEL = fixtureModel()
      setModel(FIXTURE_MODEL)
      setVersions([FIXTURE_MODEL])
      const show = (v: Viewport) => {
        v.showParts(FIXTURE_MODEL.parts)
        v.present()
      }
      if (viewport.current) show(viewport.current)
      else pending.current = () => viewport.current && show(viewport.current)
    })
  }, [])

  // Last visit's models show at once (allowance left out: only Orlon's
  // fresh answer says how many builds remain).
  const librarySnapshot = useSnapshot<Library>(
    `create3d-library:${signedInUsername}`,
    signedIn
  )
  const library = useQuery<Library, Create3DError>({
    queryKey: libraryQueryKey(signedInUsername),
    queryFn: create3dApi.library,
    enabled: signedIn,
    staleTime: 30_000,
    retry: false,
    placeholderData: librarySnapshot
      ? {
          ...librarySnapshot,
          left: null,
          limit: null,
          draftLeft: null,
          resetsAt: null,
        }
      : undefined,
  })
  // Every model (so the count is right), pictures for the first ten only.
  const librarySave = useMemo(
    () =>
      library.data && {
        ...library.data,
        models: library.data.models.map((m, i) =>
          i < 10 ? m : { ...m, thumb: null }
        ),
      },
    [library.data]
  )
  useSaveSnapshot(
    `create3d-library:${signedInUsername}`,
    librarySave,
    library.isSuccess && !library.isPlaceholderData
  )
  const highLeft = library.data?.left ?? null
  // A first build that failed keeps its turn (and the reason) on screen.
  const workspace = model !== null || busy !== null || turns.length > 0

  // The viewport mounts with the workspace; work queued before it existed
  // (an opened model, the first streamed part) runs once it is ready.
  const onReady = useCallback((v: Viewport | null) => {
    viewport.current = v
    v?.setStyle(styleRef.current)
    if (v && pending.current) {
      const run = pending.current
      pending.current = null
      run()
    }
  }, [])
  const withViewport = (run: (v: Viewport) => void) => {
    if (viewport.current) run(viewport.current)
    else pending.current = () => viewport.current && run(viewport.current)
  }

  const updateTurn = (id: number, change: Partial<Turn>) =>
    setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...change } : t)))

  const saveThumbnail = useCallback(
    async (id: string) => {
      // After the parts have finished growing in, so the picture is whole.
      await new Promise((r) => setTimeout(r, 1400))
      // Only if that model is still the one on screen: opening another in
      // the meantime must never save its picture under this one.
      if (modelRef.current?.id !== id) return
      const thumb = viewport.current?.thumbnail()
      if (thumb) {
        const saved = await create3dApi.save(id, { thumb }).then(
          () => true,
          () => false
        )
        if (saved) markStudioThumb(id)
      }
      void queryClient.invalidateQueries({ queryKey: ["create3d-library"] })
    },
    [queryClient]
  )

  /**
   * One self-check after a new build (Balanced and High): local geometry
   * checks first (broken parts hidden, problems described), then the AI sees
   * front, side and angled renders of what it built, with those findings,
   * and sends corrections only. At most once per build, so it never loops.
   * A failed check keeps the build as it was.
   */
  const selfReview = async (
    built: Model3D,
    turn: number,
    controller: AbortController,
    modelId: string
  ) => {
    updateTurn(turn, { state: "running", activity: "Checking the result" })
    // After the parts have grown in, so the renders show the whole model.
    await new Promise((r) => setTimeout(r, 1400))
    const v = viewport.current
    if (controller.signal.aborted || !v || modelRef.current?.id !== built.id)
      return
    const { issues } = v.inspect()
    const views = v.reviewViews()
    const summary = `${built.name} · ${built.parts.length} part${built.parts.length === 1 ? "" : "s"}`
    const finish = (result: string, model: Model3D) => {
      updateTurn(turn, { state: "done", activity: "", result })
      if (model.id) void saveThumbnail(model.id)
    }
    if (!views) return finish(summary, built)
    const sparseHint =
      built.parts.length < 14
        ? " The build feels sparse: refine blocky shapes into smooth loft/lathe/tube/dome/arch geometry, bevel hard edges, and add missing recognizable sub-assemblies, trim, or symmetry."
        : ""
    const findings =
      issues.length || sparseHint
        ? `\nAutomatic checks:${issues.length ? ` ${issues.join("; ")}.` : ""}${sparseHint}`
        : ""
    const next: Model3D = { ...built, parts: built.parts.slice() }
    let changes = 0
    let done: Extract<BuildEvent, { kind: "done" }> | null = null
    let failed = false
    try {
      await streamBuild(
        {
          prompt: `${built.prompt}${findings}`.slice(0, 990),
          // The default 3D choice has no row in the legacy 3D catalog, so let
          // the 3D service pick its default instead of validating it there.
          ...(modelId === AUTO ? {} : { model: modelId }),
          // Reasoning shares the reply budget: kept low so corrections get written.
          thinking: "low",
          mode: "review",
          ...adultFlag(modelId),
          id: built.id ?? undefined,
          base: { name: built.name, parts: built.parts },
          sceneQuality: built.quality,
          image: views,
        },
        (event) => {
          if (controller.signal.aborted) return
          if (event.kind === "set") {
            next.parts[event.index] = event.part
            changes++
          } else if (event.kind === "remove") {
            next.parts[event.index] = null as unknown as Part
            changes++
          } else if (event.kind === "part") {
            next.parts.push(event.part)
            changes++
          } else if (event.kind === "done") done = event
          else if (event.kind === "error") failed = true
        },
        controller.signal
      )
    } catch {
      failed = true
    }
    if (controller.signal.aborted) return
    const result = done as Extract<BuildEvent, { kind: "done" }> | null
    if (failed || !result || result.unchanged || !changes) {
      return finish(failed ? summary : `${summary} · checked`, built)
    }
    const fixed: Model3D = {
      ...next,
      id: result.id ?? built.id,
      parts: Array.isArray(result.parts)
        ? result.parts
        : next.parts.filter(Boolean),
    }
    setModel(fixed)
    // The check refines this version rather than adding a new one.
    setVersions((all) => [...all.slice(0, -1), fixed])
    withViewport((w) => w.showParts(fixed.parts))
    finish(
      `${fixed.name} · ${fixed.parts.length} parts · checked, ${changes} fix${changes === 1 ? "" : "es"}`,
      fixed
    )
  }

  const build = async (text: string, useModelId = modelId) => {
    if (busy) return
    if (!signedIn) {
      setAuthOpen(true)
      return
    }
    acceptTerms()
    const previous = modelRef.current
    // A picture attached while a model is open is a reference for editing
    // that model, not a reason to silently start a second one.
    const editing = Boolean(previous?.parts.length)
    const chosen = models.find((m) => m.id === useModelId)
    // In Orlon's 3D API reasoning shares the reply's budget, so a high chat
    // setting can leave no room for parts at all (a build that ends with
    // nothing). Fast and Balanced think briefly; High at most medium.
    const buildThinking =
      buildMode === "high" ? (effort === "low" ? "low" : "medium") : "low"
    const id = ++turnId.current
    const requestId = generateUUID()
    setTurns((all) => [
      ...all,
      {
        id,
        prompt: text || "Build from this picture",
        picture: Boolean(picture),
        modelId: useModelId,
        state: "running",
        activity: editing ? "Updating model" : "Generating 3D model",
      },
    ])
    setPrompt("")
    const controller = new AbortController()
    setBusy(controller)
    viewport.current?.setSpin(false)
    if (editing) viewport.current?.clearSelection()

    const next: Model3D = {
      id: editing ? previous!.id : null,
      name: editing ? previous!.name : "",
      prompt: editing ? previous!.prompt : text,
      quality: editing ? previous!.quality : quality,
      parts: editing ? previous!.parts.slice() : [],
    }
    let started = editing
    let changes = 0
    let finished: Extract<BuildEvent, { kind: "done" }> | null = null
    let failure: NormalizedError | null = null

    const onEvent = (event: BuildEvent) => {
      if (controller.signal.aborted) return
      switch (event.kind) {
        case "status":
          updateTurn(id, { activity: event.text })
          break
        case "name":
          next.name = event.name
          break
        case "part":
          if (!started) {
            started = true
            setModel({ ...next })
            withViewport((v) => v.clear())
          }
          next.parts.push(event.part)
          withViewport((v) => v.addPart(event.part, true))
          changes++
          updateTurn(id, {
            activity: editing
              ? `Updating model · ${changes} change${changes === 1 ? "" : "s"}`
              : `Building scene · ${next.parts.length} part${next.parts.length === 1 ? "" : "s"}`,
          })
          break
        case "set":
          next.parts[event.index] = event.part
          withViewport((v) => v.setPart(event.index, event.part))
          changes++
          updateTurn(id, {
            activity: `Updating model · ${changes} change${changes === 1 ? "" : "s"}`,
          })
          break
        case "remove":
          next.parts[event.index] = null as unknown as Part
          withViewport((v) => v.removePart(event.index))
          changes++
          updateTurn(id, {
            activity: `Updating model · ${changes} change${changes === 1 ? "" : "s"}`,
          })
          break
        case "done":
          finished = event
          break
        case "error":
          failure = normalizeError({
            surface: "3d",
            requestId,
            code: event.code,
            status: event.status,
            raw: event.message,
          })
          break
      }
    }

    const restore = () => {
      if (previous) {
        setModel(previous)
        withViewport((v) => v.showParts(previous.parts))
      } else {
        setModel(null)
        withViewport((v) => v.clear())
      }
    }

    try {
      await streamBuild(
        {
          prompt: text,
          quality: editing ? undefined : quality,
          // Explicit choices are forwarded exactly; the default selection
          // omits `model` so the 3D service uses its own default model.
          ...(useModelId === AUTO ? {} : { model: useModelId }),
          thinking: buildThinking,
          ...adultFlag(useModelId),
          ...(picture ? { image: picture } : {}),
          ...(editing
            ? {
                mode: "edit" as const,
                id: previous!.id ?? undefined,
                base: { name: previous!.name, parts: previous!.parts },
                sceneQuality: previous!.quality,
                selected,
              }
            : {}),
        },
        onEvent,
        controller.signal,
        requestId
      )
      if (controller.signal.aborted) return
      if (failure || !finished) {
        updateTurn(id, {
          state: "error",
          activity: "",
          error:
            failure ??
            normalizeError({
              surface: "3d",
              requestId,
              code: "stalled",
            }),
        })
        restore()
        return
      }
      const done = finished as Extract<BuildEvent, { kind: "done" }>
      if (done.unchanged) {
        updateTurn(id, {
          state: "done",
          activity: "",
          result: "No changes needed",
        })
        return
      }
      const final: Model3D = {
        ...next,
        id: done.id ?? next.id,
        name: done.name || next.name || "3D model",
        quality: done.quality || next.quality,
        parts: Array.isArray(done.parts)
          ? done.parts
          : next.parts.filter(Boolean),
      }
      if (final.parts.length === 0) {
        updateTurn(id, {
          state: "error",
          activity: "",
          error: normalizeError({ surface: "3d", requestId, code: "empty_response" }),
        })
        restore()
        return
      }
      setModel(final)
      setVersions((all) => [
        ...(all.length || !previous ? all : [previous]),
        final,
      ])
      setSelected([])
      // The worker repairs the scene at the end; draw its final version.
      withViewport((v) => {
        v.showParts(final.parts)
        if (!editing) v.present()
      })
      updateTurn(id, {
        state: "done",
        activity: "",
        note: done.note,
        result: `${final.name} · ${final.parts.length} part${final.parts.length === 1 ? "" : "s"}`,
      })
      setPicture(null)
      if (typeof done.left === "number") {
        queryClient.setQueryData<Library>(
          libraryQueryKey(signedInUsername),
          (old) => (old ? { ...old, left: done.left as number } : old)
        )
      }
      const canSee = useModelId === AUTO || Boolean(chosen?.vision)
      if (
        !editing &&
        buildMode !== "fast" &&
        canSee &&
        final.parts.length > 0
      ) {
        await selfReview(final, id, controller, useModelId)
      } else if (final.id) void saveThumbnail(final.id)
    } catch (error) {
      if (controller.signal.aborted) return
      const status = error instanceof Create3DError ? error.status : 0
      if (status === 401) setAuthOpen(true)
      updateTurn(id, {
        state: "error",
        activity: "",
        error: normalizeError({
          surface: "3d",
          requestId,
          code: error instanceof Create3DError ? error.code : "",
          status,
          raw: error instanceof Error ? error.message : "",
        }),
      })
      restore()
    } finally {
      setBusy((current) => (current === controller ? null : current))
    }
  }

  const stop = () => {
    if (!busy) return
    busy.abort()
    setBusy(null)
    setTurns((all) =>
      all.map((t) =>
        t.state === "running"
          ? { ...t, state: "stopped", activity: "Stopped" }
          : t
      )
    )
    const previous = versions.at(-1) ?? null
    if (previous) {
      setModel(previous)
      withViewport((v) => v.showParts(previous.parts))
    } else if (!model?.parts.length) setModel(null)
  }

  const openSaved = async (id: string) => {
    try {
      const item = await create3dApi.open(id)
      const opened: Model3D = {
        id: item.id,
        name: item.name,
        prompt: item.prompt,
        quality: item.quality || "draft",
        reference: item.reference,
        parts: item.parts,
      }
      busy?.abort()
      setBusy(null)
      setModel(opened)
      setVersions([opened])
      setTurns([])
      setSelected([])
      setLibraryOpen(false)
      withViewport((v) => {
        v.showParts(opened.parts)
        v.present(4000)
      })
      // Models saved before the studio thumbnails get one the first time
      // they're opened (remembered on this device so it happens once).
      if (!item.hasThumbnail || !hasStudioThumb(item.id))
        void saveThumbnail(item.id)
    } catch (error) {
      toast({
        title:
          error instanceof Error ? error.message : "That model couldn't open.",
        status: "error",
      })
    }
  }

  const deepLinked = useRef(false)
  useEffect(() => {
    if (deepLinked.current) return
    deepLinked.current = true
    const params = new URLSearchParams(window.location.search)
    const idParam = params.get("id")?.trim()
    const inlineParam = params.get("inline")
    const fromParam = params.get("from")
    if (fromParam === "art") {
      try {
        const raw = window.sessionStorage.getItem(ART_TO_3D_STORAGE_KEY)
        if (raw) {
          window.sessionStorage.removeItem(ART_TO_3D_STORAGE_KEY)
          const parsed = JSON.parse(raw) as { image?: string; prompt?: string }
          if (typeof parsed.image === "string" && parsed.image.startsWith("data:image/")) {
            setPicture(parsed.image)
            if (typeof parsed.prompt === "string" && parsed.prompt.trim()) {
              setPrompt(parsed.prompt.trim())
            } else {
              setPrompt("Turn this drawing into a 3D model")
            }
          }
        }
      } catch {
        // Ignore malformed handoff payload.
      }
      return
    }
    if (idParam && /^[a-z0-9_-]{4,64}$/i.test(idParam)) {
      void openSaved(idParam)
      return
    }
    if (inlineParam === "1") {
      try {
        const raw = window.sessionStorage.getItem(INLINE_CREATOR_STORAGE_KEY)
        if (!raw) return
        window.sessionStorage.removeItem(INLINE_CREATOR_STORAGE_KEY)
        const parsed = parseInlineModel3D(raw)
        if (!parsed) return
        const loaded: Model3D = {
          id: null,
          name: parsed.name,
          prompt: parsed.prompt || parsed.name,
          quality: "draft",
          parts: parsed.parts,
        }
        setModel(loaded)
        setVersions([loaded])
        setTurns([])
        setSelected([])
        withViewport((v) => {
          v.showParts(loaded.parts, true)
          v.present(3000)
        })
      } catch {
        // Ignore malformed deep-link payload.
      }
    }
  }, [])

  const persist = async (next: Model3D) => {
    if (!next.id) return
    try {
      await create3dApi.save(next.id, {
        name: next.name,
        quality: next.quality,
        reference: next.reference || "",
        parts: next.parts,
      })
      void saveThumbnail(next.id)
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : "Couldn't save that.",
        status: "error",
      })
    }
  }

  const showVersion = (index: number) => {
    const chosen = versions[index]
    if (!chosen || busy) return
    setModel(chosen)
    setSelected([])
    withViewport((v) => v.showParts(chosen.parts))
    void persist(chosen)
  }

  // Direct edits come in bursts (dragging a colour). A burst is one
  // version and one save: the first change adds a version, later ones in
  // the same burst replace it, and the save waits until edits pause.
  const editBurst = useRef<{
    timer: number
    latest: Model3D | null
    mine: WeakSet<Model3D>
  }>({ timer: 0, latest: null, mine: new WeakSet() })
  useEffect(() => () => window.clearTimeout(editBurst.current.timer), [])
  // Anything else changing the model (a version, another model, a build)
  // ends the burst: its edit saves now and the next edit starts fresh.
  useEffect(() => {
    const burst = editBurst.current
    if (!burst.latest || !model || burst.mine.has(model)) return
    const done = burst.latest
    window.clearTimeout(burst.timer)
    burst.latest = null
    void persist(done)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on model change only
  }, [model])
  const applyPartChange = (change: Partial<Part>) => {
    const burst = editBurst.current
    // Edits can outpace renders, so a burst builds on its own latest model.
    const base = burst.latest ?? model
    if (!base || !selected.length) return
    const continuing = burst.latest !== null
    const parts = base.parts.map((p, i) =>
      selected.includes(i) && p ? ({ ...p, ...change } as Part) : p
    )
    const next = { ...base, parts }
    burst.mine.add(next)
    setModel(next)
    setVersions((all) =>
      continuing && all.length ? [...all.slice(0, -1), next] : [...all, next]
    )
    for (const i of selected)
      if (parts[i]) viewport.current?.setPart(i, parts[i], false)
    burst.latest = next
    window.clearTimeout(burst.timer)
    burst.timer = window.setTimeout(() => {
      const done = burst.latest
      burst.latest = null
      if (done) void persist(done)
    }, 700)
  }

  const commitModelParts = (next: Model3D) => {
    setModel(next)
    setVersions((all) => [...all, next])
    withViewport((v) => v.showParts(next.parts))
    void persist(next)
  }

  const addShapePart = (presetId: string) => {
    if (busy) return
    const part = createShapePreset(presetId)
    const base: Model3D = model ?? {
      id: null,
      name: part.name || "Custom 3D model",
      prompt: "",
      quality: "draft",
      parts: [],
    }
    const existingNames = new Set(base.parts.map((p) => p?.name).filter(Boolean))
    let candidate = part.name
    let n = 2
    while (existingNames.has(candidate)) candidate = `${part.name} ${n++}`
    part.name = candidate
    const parts = [...base.parts, part]
    const next = { ...base, parts }
    setModel(next)
    setVersions((all) => [...all, next])
    withViewport((v) => {
      v.addPart(part, true)
      v.select([parts.length - 1])
    })
    void persist(next)
  }

  const duplicateSelected = () => {
    if (busy || !model || !selected.length) return
    const clones = selected
      .map((i) => model.parts[i])
      .filter(Boolean)
      .map((p) => {
        const copy = JSON.parse(JSON.stringify(p)) as Part
        copy.position = [
          copy.position[0] + 0.35,
          copy.position[1],
          copy.position[2],
        ]
        copy.name = `${copy.name || "Part"} copy`
        return copy
      })
    if (!clones.length) return
    const nextParts = [...model.parts, ...clones]
    const next = { ...model, parts: nextParts }
    const startIdx = model.parts.length
    commitModelParts(next)
    withViewport((v) =>
      v.select(clones.map((_, offset) => startIdx + offset))
    )
  }

  const mirrorSelected = () => {
    if (busy || !model || !selected.length) return
    const mirrored = selected
      .map((i) => model.parts[i])
      .filter(Boolean)
      .map((p) => {
        const copy = JSON.parse(JSON.stringify(p)) as Part
        copy.position = [-copy.position[0], copy.position[1], copy.position[2]]
        copy.rotation = [copy.rotation[0], -copy.rotation[1], -copy.rotation[2]]
        copy.name = `${copy.name || "Part"} (mirrored)`
        return copy
      })
    if (!mirrored.length) return
    const nextParts = [...model.parts, ...mirrored]
    const next = { ...model, parts: nextParts }
    const startIdx = model.parts.length
    commitModelParts(next)
    withViewport((v) =>
      v.select(mirrored.map((_, offset) => startIdx + offset))
    )
  }

  const deleteSelected = () => {
    if (busy || !model || !selected.length) return
    const removeSet = new Set(selected)
    const remaining = model.parts.filter((_, i) => !removeSet.has(i))
    const next = { ...model, parts: remaining }
    setSelected([])
    commitModelParts(next)
  }

  const commitRename = async () => {
    if (renaming === null || !model) return
    const name = renaming.trim().slice(0, 60)
    setRenaming(null)
    if (!name || name === model.name) return
    const next = { ...model, name }
    setModel(next)
    setVersions((all) => all.map((v) => (v === model ? next : v)))
    await persist(next)
    void queryClient.invalidateQueries({ queryKey: ["create3d-library"] })
  }

  const exportModel = async (kind: ExportKind) => {
    const v = viewport.current
    if (!v || !model) return
    setExporting(true)
    try {
      const blob = await v.export(kind)
      saveFile(blob, kind, model.name)
      toast({ title: `Saved ${model.name}.${kind}`, status: "success" })
    } catch {
      toast({
        title: "That file couldn't be made. Try another format.",
        status: "error",
      })
    } finally {
      setExporting(false)
    }
  }

  const choosePicture = async (file: File | null) => {
    if (!file) return setPicture(null)
    if (!file.type.startsWith("image/")) {
      toast({ title: "Choose a picture.", status: "error" })
      return
    }
    try {
      setPicture(await toJpeg(file))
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

  const startNew = () => {
    busy?.abort()
    setBusy(null)
    setModel(null)
    setVersions([])
    setTurns([])
    setSelected([])
    setPrompt("")
    setPicture(null)
    setExpanded(false)
  }

  const selectedNames = useMemo(
    () =>
      selected.map((i) => model?.parts[i]?.name).filter(Boolean) as string[],
    [selected, model]
  )
  const placeholder = !workspace
    ? "Describe a model or scene…"
    : selected.length === 1
      ? `Edit ${selectedNames[0]?.toLowerCase() || "this part"}…`
      : selected.length > 1
        ? `Edit ${selected.length} parts…`
        : "Describe a change…"
  const running = turns.find((t) => t.state === "running")
  const hasError = turns.at(-1)?.state === "error"
  const activeActivityKey = `${activityTick}:${Boolean(busy)}:${hasError ? 1 : 0}:${prompt.length > 0 ? 1 : 0}:${picture ? 1 : 0}:${turns.length}:${model?.id ?? ""}:${buildMode}`
  const isMascotSleeping =
    !busy && !hasError && sleptForKey === activeActivityKey

  useEffect(() => {
    if (busy || hasError) return
    const timer = window.setTimeout(() => {
      setSleptForKey(activeActivityKey)
    }, INACTIVITY_SLEEP_MS)
    return () => window.clearTimeout(timer)
  }, [activeActivityKey, busy, hasError])

  const homeDrawerSwipe = useEdgeSwipeOpen({
    onOpen: () => setOpenMobile(true),
    enabled: !workspace && isMobile && !openMobile,
    fullSurface: true,
  })

  const homeMood: MascotMood = hasError
    ? "error"
    : isMascotSleeping
      ? "sleeping"
      : prompt.trim() || picture
        ? "typing"
        : "idle"
  const mascotMood: MascotMood = hasError
    ? "error"
    : busy
      ? running?.activity.startsWith("Checking")
        ? "thinking"
        : "building"
      : isMascotSleeping
        ? "sleeping"
        : prompt.trim() || picture
          ? "typing"
          : "idle"
  const versionIndex = model ? versions.indexOf(model) : -1

  const retryTurn = (turn: Turn) => {
    if (busy) return
    // Replace the failed turn rather than adding a second prompt.
    setTurns((all) => all.filter((t) => t.id !== turn.id))
    setModelId(turn.modelId)
    void build(turn.prompt, turn.modelId)
  }

  const composer = (
    <Create3DComposer
      value={prompt}
      onValueChange={setPrompt}
      onSubmit={() => build(prompt.trim())}
      onStop={stop}
      busy={busy !== null}
      placeholder={placeholder}
      modelId={modelId}
      onModelChange={setModelId}
      picture={picture}
      onPicture={choosePicture}
      mode={buildMode}
      onMode={chooseMode}
      showQuality={signedIn}
      highLeft={highLeft}
      mascotMood={workspace ? mascotMood : undefined}
      mascotAccessory="hardhat"
      allowCompact={!workspace}
      onComposerActivity={noteComposerActivity}
    />
  )

  return (
    <div
      ref={roomRef}
      className="relative flex h-full min-h-0 w-full flex-col overflow-hidden"
    >
      {chosenModel?.uncensored && (
        <AdultConfirm
          key={chosenModel.id}
          model={chosenModel}
          onDecline={() => setModelId(AUTO)}
        />
      )}
      {!workspace && signedIn && (
        <div className={HEADER_ACTIONS_POSITION}>
          <HeaderAction
            icon={LibraryBig}
            label="Your models"
            onClick={() => setLibraryOpen(true)}
          />
        </div>
      )}
      <AnimatePresence mode="popLayout" initial={false}>
        {!workspace ? (
          <motion.div
            key="home"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.985 }}
            transition={{ duration: 0.2, ease: EASE_STANDARD }}
            className="@container/main relative isolate flex min-h-0 flex-1 flex-col overflow-y-auto"
            {...homeDrawerSwipe}
          >
            {stageGrid && (
              <div aria-hidden className="orlon-chat-stage-backdrop pointer-events-none absolute inset-0 -z-10" />
            )}
            <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-end md:justify-center md:pt-[min(7vh,4rem)]">
              <div className={cn(COMPOSER_WELCOME_LAYOUT, "flex-col")}>
                <GreetingMascotStage mood={homeMood} accessory="hardhat">
                  <GreetingReveal
                    as="h1"
                    text="What would you like to build?"
                    delay={32}
                    className={cn(
                      COMPOSER_WELCOME_HEADING,
                      "greeting-3d max-md:mb-0 max-md:max-w-[21rem] max-md:text-[clamp(1.3125rem,5.4vw,1.5rem)]"
                    )}
                  />
                </GreetingMascotStage>
              </div>
              <ComposerDock
                className="max-md:shrink-0 max-md:px-3 max-md:in-data-[keyboard=open]:pb-2"
                composer={composer}
                suggestions={
                  <Suggestions
                    config={CREATE3D_SUGGESTIONS}
                    value={prompt}
                    onValueChange={(next) => {
                      noteComposerActivity()
                      setPrompt(next)
                    }}
                    onSuggestion={(s) => {
                      noteComposerActivity()
                      void build(s)
                    }}
                  />
                }
              />
            </div>
            <ComposerFooter />
          </motion.div>
        ) : (
          <motion.div
            key="workspace"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_STANDARD }}
            className={cn(
              "flex min-h-0 flex-1 flex-col",
              stacked
                ? "pt-[calc(var(--spacing-app-header)+env(safe-area-inset-top))]"
                : "flex-row gap-3 p-3"
            )}
          >
            {/* Conversation and editing (desktop). */}
            {!stacked && (
              <aside
                className="relative flex min-h-0 shrink-0 flex-col"
                // Never wider than leaves the viewer ~440px; never under 280.
                style={{
                  width: `min(${panel}px, max(280px, calc(100% - 440px)))`,
                }}
              >
                <header className="flex h-11 items-center gap-1 px-1">
                  {renaming !== null ? (
                    <Input
                      autoFocus
                      value={renaming}
                      maxLength={60}
                      onChange={(e) => setRenaming(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void commitRename()
                        if (e.key === "Escape") setRenaming(null)
                      }}
                      className="h-8 text-sm pointer-coarse:min-h-11 pointer-coarse:text-base"
                      aria-label="Model name"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => model?.id && setRenaming(model.name)}
                      disabled={!model?.id}
                      className="hover:bg-accent min-w-0 truncate rounded-md px-2 py-1 text-left text-[15px] font-semibold tracking-tight transition-colors pointer-coarse:min-h-11"
                      title={model?.id ? "Rename" : undefined}
                    >
                      {model?.name || "New model"}
                    </button>
                  )}
                  <VersionMenu
                    count={versions.length}
                    index={versionIndex}
                    onPick={showVersion}
                    disabled={busy !== null}
                  />
                  {/* Icon buttons with tooltips: the panel can be narrow,
                      and the model's name should get the room. */}
                  <div className="ml-auto flex shrink-0 items-center">
                    <AddShapeMenu disabled={busy !== null} onAdd={addShapePart} />
                    {signedIn && (
                      <HeaderAction
                        compact
                        icon={LibraryBig}
                        label="Your models"
                        onClick={() => setLibraryOpen(true)}
                      />
                    )}
                    <HeaderAction
                      compact
                      icon={Plus}
                      label="New model"
                      onClick={startNew}
                    />
                  </div>
                </header>
                <TurnList
                  turns={turns}
                  parts={model?.parts ?? []}
                  selected={selected}
                  onPickPart={(i) =>
                    selected.length === 1 && selected[0] === i
                      ? viewport.current?.clearSelection()
                      : viewport.current?.select([i])
                  }
                  onRetryError={retryTurn}
                  retrying={busy !== null}
                />
                <AnimatePresence>
                  {selected.length > 0 && model && (
                    <PartPanel
                      parts={selected
                        .map((i) => model.parts[i])
                        .filter(Boolean)}
                      palette={model.parts.map((p) => p.color)}
                      onChange={applyPartChange}
                      onDuplicate={duplicateSelected}
                      onMirror={mirrorSelected}
                      onDelete={deleteSelected}
                      onClear={() => viewport.current?.clearSelection()}
                    />
                  )}
                </AnimatePresence>
                <div className="pt-8">{composer}</div>
                <ResizeHandle width={panel} onWidth={setPanel} />
              </aside>
            )}

            <Stage
              className={cn("min-h-0 flex-1", stacked && "mx-4 mb-3")}
              onReady={onReady}
              onSelect={setSelected}
              onExport={exportModel}
              canExport={Boolean(model?.parts.length) && !busy}
              exporting={exporting}
              expanded={expanded}
              onExpand={setExpanded}
              hasModel={Boolean(model?.parts.length)}
              parts={model?.parts}
              placeholder={busy !== null && !model?.parts.length}
              overlay={
                <>
                  {/* Desktop shows progress once, in the conversation. */}
                  <AnimatePresence>
                    {running && stacked && (
                      <motion.div
                        key="activity"
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="bg-popover/85 border-border/60 absolute top-3 start-3 flex max-w-[calc(100%-7rem)] items-center gap-2 rounded-full border px-3 py-1.5 text-xs backdrop-blur-xl"
                        aria-live="polite"
                      >
                        <Loader2
                          className="size-3.5 shrink-0 animate-spin"
                          strokeWidth={2}
                        />
                        <span className="truncate">{running.activity}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {stacked && (
                    <>
                      {model && !running && (
                        <div className="absolute top-3 left-3 flex max-w-[calc(100%-7.5rem)] items-center gap-1.5">
                          <span className="bg-popover/85 border-border/60 shadow-elevated truncate rounded-full border px-3 py-1.5 text-[13px] font-medium backdrop-blur-xl">
                            {model.name || "New model"}
                          </span>
                          {versions.length > 1 && (
                            <span className="bg-popover/85 border-border/60 shadow-elevated shrink-0 rounded-full border backdrop-blur-xl">
                              <VersionMenu
                                count={versions.length}
                                index={versionIndex}
                                onPick={showVersion}
                                disabled={busy !== null}
                              />
                            </span>
                          )}
                        </div>
                      )}
                      <div className="absolute top-3 right-3 flex items-center gap-1.5">
                        <AddShapeMenu
                          disabled={busy !== null}
                          onAdd={addShapePart}
                          className={GLASS_BUTTON}
                        />
                        {signedIn && (
                          <button
                            type="button"
                            aria-label="Your models"
                            onClick={() => setLibraryOpen(true)}
                            className={GLASS_BUTTON}
                          >
                            <LibraryBig
                              className="size-[18px]"
                              strokeWidth={1.8}
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label="New model"
                          onClick={startNew}
                          className={GLASS_BUTTON}
                        >
                          <Plus className="size-[18px]" strokeWidth={1.9} />
                        </button>
                      </div>
                    </>
                  )}
                </>
              }
            />

            {/* Phones: the composer stays anchored under the model. */}
            {stacked && (
              <div className="shrink-0 px-3 pt-6 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:in-data-[keyboard=open]:pb-2">
                {turns.at(-1)?.state === "error" && turns.at(-1)?.error && (
                  <div className="mb-2">
                    <ErrorNotice
                      error={turns.at(-1)!.error!}
                      onRetry={() => retryTurn(turns.at(-1)!)}
                      retrying={busy !== null}
                    />
                  </div>
                )}
                <AnimatePresence>
                  {selected.length > 0 && model && (
                    <div className="mb-2 max-h-60 overflow-y-auto">
                      <PartPanel
                        parts={selected
                          .map((i) => model.parts[i])
                          .filter(Boolean)}
                        palette={model.parts.map((p) => p.color)}
                        onChange={applyPartChange}
                        onDuplicate={duplicateSelected}
                        onMirror={mirrorSelected}
                        onDelete={deleteSelected}
                        onClear={() => viewport.current?.clearSelection()}
                      />
                    </div>
                  )}
                </AnimatePresence>
                {composer}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <LibraryDialog
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        library={library}
        libraryKey={libraryQueryKey(signedInUsername)}
        onOpen={openSaved}
        currentId={model?.id ?? null}
        onNew={() => {
          startNew()
          setLibraryOpen(false)
        }}
        onDeleted={(id) => {
          if (model?.id === id) startNew()
        }}
      />
      <OrlonAuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        initialMode="signup"
      />
    </div>
  )
}

function VersionMenu({
  count,
  index,
  onPick,
  disabled,
}: {
  count: number
  index: number
  onPick: (index: number) => void
  disabled: boolean
}) {
  if (count < 2) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Model versions"
          className="text-muted-foreground hover:text-foreground data-[state=open]:bg-accent h-8 shrink-0 gap-1 rounded-full px-2.5 text-xs tabular-nums pointer-coarse:min-h-11"
        >
          <History className="size-3.5" strokeWidth={1.8} />
          {index >= 0 ? index + 1 : count}
          <ChevronDown className="size-3" strokeWidth={2} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
          Versions
        </DropdownMenuLabel>
        {Array.from({ length: count }, (_, i) => count - 1 - i).map((i) => (
          <DropdownMenuItem key={i} onSelect={() => onPick(i)}>
            <span className="flex-1">
              Version {i + 1}
              {i === count - 1 ? " · latest" : ""}
            </span>
            {i === index && <Check className="size-4" strokeWidth={2} />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const SHAPE_CATEGORIES: readonly ShapeCategory[] = [
  "Basic",
  "Architectural",
  "Sculpted & Mechanical",
]

function AddShapeMenu({
  onAdd,
  disabled,
  className,
}: {
  onAdd: (presetId: string) => void
  disabled?: boolean
  className?: string
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button
          type="button"
          aria-label="Add 3D shape"
          title="Add shape"
          className={
            className ??
            "text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring ease-standard grid size-8 place-items-center rounded-full transition-colors duration-(--duration-hover) outline-none focus-visible:ring-[3px] disabled:opacity-50 pointer-coarse:size-11"
          }
        >
          <Shapes className="size-4" strokeWidth={1.8} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-80 w-52 overflow-y-auto"
      >
        {SHAPE_CATEGORIES.map((category) => (
          <div key={category} className="py-0.5">
            <DropdownMenuLabel className="text-muted-foreground px-2 py-1 text-[11px] font-medium">
              {category}
            </DropdownMenuLabel>
            {SHAPE_PRESETS.filter((s) => s.category === category).map(
              (preset) => (
                <DropdownMenuItem
                  key={preset.id}
                  onSelect={() => onAdd(preset.id)}
                >
                  {preset.label}
                </DropdownMenuItem>
              )
            )}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The finished model's real parts, under the latest result: a swatch and a
 * name each. Picking one selects it in the viewport (and edits target it).
 */
function PartChips({
  parts,
  selected,
  onPick,
}: {
  parts: Part[]
  selected: number[]
  onPick: (index: number) => void
}) {
  const MAX = 18
  const shown = parts.slice(0, MAX)
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Parts">
      {shown.map((part, i) => {
        const on = selected.includes(i)
        return (
          <motion.li
            key={`${i}-${part.name}`}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.2,
              ease: EASE_STANDARD,
              delay: 0.04 + i * 0.025,
            }}
          >
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onPick(i)}
              className={cn(
                "ease-standard focus-visible:ring-ring inline-flex h-7 min-h-7 max-w-[12.5rem] items-center gap-1.5 rounded-full border pr-2.5 pl-1.5 text-xs transition-[background-color,border-color,color,scale] duration-(--duration-hover) outline-none focus-visible:ring-[3px] active:scale-[0.97] pointer-coarse:min-h-11",
                on
                  ? "bg-selected border-foreground/20 text-foreground"
                  : "border-(--edge) bg-(--chip) text-foreground/85 hover:bg-(--chip-hover) hover:text-foreground"
              )}
            >
              <span
                aria-hidden
                className="size-3.5 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]"
                style={{
                  background: /^#[0-9a-f]{3,8}$/i.test(part.color)
                    ? part.color
                    : "var(--muted)",
                }}
              />
              <span className="truncate capitalize">
                {part.name || part.type}
              </span>
            </button>
          </motion.li>
        )
      })}
      {parts.length > MAX && (
        <li className="text-muted-foreground inline-flex h-7 items-center px-1 text-xs">
          +{parts.length - MAX} more
        </li>
      )}
    </ul>
  )
}

function TurnList({
  turns,
  parts = [],
  selected = [],
  onPickPart,
  onRetryError,
  retrying = false,
}: {
  turns: Turn[]
  parts?: Part[]
  selected?: number[]
  onPickPart?: (index: number) => void
  onRetryError?: (turn: Turn) => void
  retrying?: boolean
}) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" })
  }, [turns])
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-1 py-2">
      {turns.length === 0 ? (
        <div className="flex flex-col gap-1 px-2 pt-2">
          <p className="text-muted-foreground text-sm text-pretty">
            Describe a change, or pick a part to edit just that part.
          </p>
          {parts.length > 1 && onPickPart && (
            <PartChips parts={parts} selected={selected} onPick={onPickPart} />
          )}
        </div>
      ) : (
        <ol className="flex flex-col gap-4">
          {turns.map((turn) => (
            <motion.li
              key={turn.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: EASE_STANDARD }}
              className="flex flex-col gap-1.5"
            >
              <p className="orlon-user-bubble bg-accent/75 orlon-reply-type ms-auto max-w-[85%] rounded-2xl border border-black/[0.06] px-4 py-2 leading-normal wrap-anywhere shadow-[inset_0_1px_0_rgb(255_255_255/0.3)] dark:border-white/[0.08] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]">
                {turn.prompt}
              </p>
              {turn.state === "running" ? (
                <p className="text-muted-foreground flex items-center gap-2 px-2 text-xs">
                  <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
                  <span className="tabular-nums">{turn.activity}</span>
                </p>
              ) : turn.state === "done" ? (
                <div className="flex flex-col gap-0.5 px-2 text-xs">
                  <p className="text-foreground/85 flex items-center gap-1.5">
                    <Check
                      className="text-success size-3.5"
                      strokeWidth={2.2}
                    />
                    {turn.result}
                  </p>
                  {turn.note && (
                    <p className="text-muted-foreground">{turn.note}</p>
                  )}
                  {turn.id === turns[turns.length - 1]?.id &&
                    parts.length > 1 &&
                    onPickPart && (
                      <PartChips
                        parts={parts}
                        selected={selected}
                        onPick={onPickPart}
                      />
                    )}
                </div>
              ) : turn.state === "error" && turn.error ? (
                <ErrorNotice
                  error={turn.error}
                  onRetry={
                    turn.id === turns[turns.length - 1]?.id &&
                    !retrying &&
                    onRetryError
                      ? () => onRetryError(turn)
                      : undefined
                  }
                  retrying={retrying}
                />
              ) : (
                <p className="text-muted-foreground px-2 text-xs">
                  {turn.activity}
                </p>
              )}
            </motion.li>
          ))}
        </ol>
      )}
      <div ref={end} />
    </div>
  )
}

/** Drag to resize the conversation panel; keyboard arrows too. */
function ResizeHandle({
  width,
  onWidth,
}: {
  width: number
  onWidth: (w: number) => void
}) {
  const clamp = (w: number) => Math.min(560, Math.max(300, w))
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize panel"
      aria-valuenow={Math.round(width)}
      aria-valuemin={300}
      aria-valuemax={560}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onWidth(clamp(width - 24))
        if (e.key === "ArrowRight") onWidth(clamp(width + 24))
      }}
      onPointerDown={(e) => {
        const startX = e.clientX
        const start = width
        const el = e.currentTarget
        el.setPointerCapture(e.pointerId)
        const move = (ev: PointerEvent) =>
          onWidth(clamp(start + ev.clientX - startX))
        const up = () => {
          el.removeEventListener("pointermove", move)
          el.removeEventListener("pointerup", up)
        }
        el.addEventListener("pointermove", move)
        el.addEventListener("pointerup", up)
      }}
      className="group/handle focus-visible:ring-ring absolute top-0 right-0 bottom-0 z-10 flex w-3 cursor-col-resize justify-center outline-none focus-visible:ring-[3px]"
    >
      <span className="bg-border group-hover/handle:bg-foreground/30 group-active/handle:bg-foreground/40 my-auto h-10 w-1 rounded-full opacity-0 transition-[opacity,background-color] duration-(--duration-hover) group-hover/handle:opacity-100 group-focus-visible/handle:opacity-100" />
    </div>
  )
}

export { EXPORTS }
