"use client"

import { CodeBlockView } from "@/components/prompt-kit/code-block"
import { toast } from "@/components/ui/toast"
import { copyText } from "@/lib/clipboard"
import { EASE_STANDARD } from "@/lib/motion"
import { openInOrlonCode } from "@/lib/orlon-code-handoff"
import { submitToChat } from "@/lib/orlon-ui/actions"
import {
  useCanvas,
  type CanvasArtifact,
  type CanvasViewMode,
} from "@/lib/orlon-ui/canvas"
import {
  buildStandaloneDownload,
  prepareHtmlPreview,
  previewKindFor,
} from "@/lib/orlon-ui/canvas-preview"
import { AdaptiveFrame } from "@/lib/orlon-ui/sandbox/adaptive-frame"
import { cn } from "@/lib/utils"
import {
  ArrowUp,
  Check,
  Code2,
  Copy,
  Download,
  FileText,
  Maximize2,
  Minimize2,
  Monitor,
  RotateCcw,
  Smartphone,
  Sparkles,
  SquareTerminal,
  Tablet,
  X,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { lazy, Suspense, useEffect, useMemo, useState } from "react"

const Markdown = lazy(() =>
  import("@/components/prompt-kit/markdown").then(({ Markdown }) => ({ default: Markdown }))
)

type ViewportPreset = "full" | "tablet" | "mobile"

const VIEWPORT_WIDTHS: Record<
  ViewportPreset,
  { label: string; width: string; Icon: typeof Monitor }
> = {
  full: { label: "Desktop", width: "100%", Icon: Monitor },
  tablet: { label: "Tablet", width: "768px", Icon: Tablet },
  mobile: { label: "Mobile", width: "390px", Icon: Smartphone },
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function initialCodeFor(artifact: CanvasArtifact): string {
  if (artifact.kind === "code") return artifact.code
  if (artifact.kind === "adaptive") {
    if (artifact.source?.code) return artifact.source.code
    return buildStandaloneDownload({
      kind: "adaptive",
      title: artifact.title,
      html: artifact.html,
      css: artifact.css,
      js: artifact.js,
    }).content
  }
  return artifact.body
}

function DraftCanvas({
  subject,
  body,
  onSubjectChange,
  onBodyChange,
}: {
  subject: string | undefined
  body: string
  onSubjectChange: (value: string) => void
  onBodyChange: (value: string) => void
}) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      {subject !== undefined && (
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs">Subject</span>
          <input
            type="text"
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
            className="border-border/70 bg-card text-foreground focus:border-ring rounded-xl border px-3 py-2 text-base outline-none pointer-coarse:min-h-11 md:text-sm"
          />
        </label>
      )}
      <textarea
        value={body}
        onChange={(e) => onBodyChange(e.target.value)}
        className="border-border/70 bg-card text-foreground focus:border-ring min-h-0 flex-1 resize-none rounded-xl border p-3.5 text-base leading-relaxed outline-none md:text-sm"
        aria-label="Draft content"
      />
    </div>
  )
}

function CanvasSession({
  artifact,
  closeCanvas,
}: {
  artifact: CanvasArtifact
  closeCanvas: () => void
}) {
  const initialSource = useMemo(() => initialCodeFor(artifact), [artifact])
  const previewKind =
    artifact.kind === "adaptive"
      ? "html"
      : artifact.kind === "code"
        ? previewKindFor(artifact.language, initialSource)
        : null
  const canPreview = previewKind !== null

  const defaultView: CanvasViewMode =
    artifact.kind === "draft"
      ? "edit"
      : (artifact.initialView ?? (canPreview ? "preview" : "preview"))

  const [viewMode, setViewMode] = useState<CanvasViewMode>(defaultView)
  const [editedCode, setEditedCode] = useState(initialSource)
  const [debouncedCode, setDebouncedCode] = useState(initialSource)
  const [subject, setSubject] = useState(
    artifact.kind === "draft" ? artifact.subject : undefined
  )
  const [body, setBody] = useState(
    artifact.kind === "draft" ? artifact.body : ""
  )
  const [viewport, setViewport] = useState<ViewportPreset>("full")
  const [wide, setWide] = useState(false)
  const [copied, setCopied] = useState(false)
  const [editPrompt, setEditPrompt] = useState("")

  // Keep live iframe renders responsive without restarting the sandbox on every keystroke.
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedCode(editedCode), 180)
    return () => window.clearTimeout(t)
  }, [editedCode])

  const isEdited =
    artifact.kind === "draft"
      ? body !== artifact.body || subject !== artifact.subject
      : editedCode !== initialSource

  const framePayload = useMemo((): {
    html: string
    css?: string
    js?: string
  } => {
    if (artifact.kind === "adaptive" && !isEdited) {
      return {
        html: artifact.html,
        css: artifact.css,
        js: artifact.js,
      }
    }
    return prepareHtmlPreview(debouncedCode)
  }, [artifact, debouncedCode, isEdited])

  const language =
    artifact.kind === "code"
      ? artifact.language
      : artifact.kind === "adaptive"
        ? artifact.source?.language ?? "html"
        : undefined

  const downloadSpec = useMemo(
    () =>
      artifact.kind === "draft"
        ? buildStandaloneDownload({
            kind: "draft",
            title: artifact.title,
            subject,
            body,
          })
        : artifact.kind === "adaptive" && !isEdited
          ? buildStandaloneDownload({
              kind: "adaptive",
              title: artifact.title,
              html: artifact.html,
              css: artifact.css,
              js: artifact.js,
            })
          : buildStandaloneDownload({
              kind: "code",
              title: artifact.title,
              language,
              code: editedCode,
            }),
    [artifact, body, editedCode, isEdited, language, subject]
  )

  const handleCopy = async () => {
    const ok = await copyText(downloadSpec.content)
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } else {
      toast({ title: "Couldn't copy that.", status: "error" })
    }
  }

  const handleReset = () => {
    setEditedCode(initialSource)
    setDebouncedCode(initialSource)
    if (artifact.kind === "draft") {
      setSubject(artifact.subject)
      setBody(artifact.body)
    }
  }

  const sendCanvasEdit = (e: React.FormEvent) => {
    e.preventDefault()
    const prompt = editPrompt.trim()
    if (!prompt) return
    setEditPrompt("")
    if (!isEdited) {
      void submitToChat(`Update "${artifact.title}": ${prompt}`)
      return
    }
    const currentText =
      artifact.kind === "draft"
        ? `Subject: ${subject}\n\n${body}`
        : editedCode
    const snippet = currentText.slice(0, 12_000)
    const lang = artifact.kind === "code" ? artifact.language || "" : ""
    void submitToChat(
      `Update "${artifact.title}": ${prompt}\n\nHere is my current edited version from Canvas:\n\`\`\`${lang}\n${snippet}\n\`\`\``
    )
  }

  const Icon =
    artifact.kind === "adaptive"
      ? Sparkles
      : artifact.kind === "code"
        ? Code2
        : FileText

  const tabs: { id: CanvasViewMode; label: string }[] = canPreview
    ? [
        { id: "preview", label: "Preview" },
        { id: "split", label: "Split" },
        { id: "edit", label: "Code" },
      ]
    : [
        { id: "preview", label: "Code" },
        { id: "edit", label: "Edit" },
      ]

  const showPreviewPane =
    artifact.kind !== "draft" &&
    canPreview &&
    (viewMode === "preview" || viewMode === "split")
  const showEditorPane =
    artifact.kind !== "draft" &&
    (viewMode === "edit" || (canPreview && viewMode === "split"))

  return (
    <motion.aside
      key="orlon-canvas-pane"
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.22, ease: EASE_STANDARD }}
      aria-label={artifact.title}
      className={cn(
        // Phones: sized to the visible viewport (lib/viewport.ts), like the app
        // shell, so the edit box stays above Safari's toolbar and the
        // keyboard instead of sliding under them.
        "border-border/60 bg-background fixed inset-x-0 top-(--app-top,0px) z-(--z-dialog) flex h-(--app-height,100dvh) flex-col pt-[env(safe-area-inset-top)] md:static md:z-auto md:h-full md:shrink-0 md:border-l md:pt-0",
        wide || viewMode === "split"
          ? "md:w-[58%] md:max-w-[920px] md:min-w-[420px]"
          : "md:w-[46%] md:max-w-[660px] md:min-w-[360px]"
      )}
    >
      <header className="border-border/60 flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="bg-muted text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-lg">
            <Icon className="size-3.5" strokeWidth={1.8} />
          </span>
          <span className="text-foreground truncate text-sm font-medium">
            {artifact.title}
          </span>
          {isEdited && (
            <span className="bg-primary/10 text-primary shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium">
              Edited
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {artifact.kind !== "draft" && (
            <div className="bg-muted/70 mr-1 flex h-7 items-center rounded-lg p-0.5 text-xs">
              {tabs.map((tab) => {
                const active = viewMode === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setViewMode(tab.id)}
                    className={
                      active
                        ? "bg-background text-foreground inline-flex min-h-6 items-center rounded-md px-2.5 font-medium shadow-sm pointer-coarse:min-h-11"
                        : "text-muted-foreground hover:text-foreground inline-flex min-h-6 items-center rounded-md px-2.5 transition-colors pointer-coarse:min-h-11"
                    }
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>
          )}
          {isEdited && (
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset edits"
              title="Reset to original"
              className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex size-8 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:size-11"
            >
              <RotateCcw className="size-3.5" strokeWidth={1.8} />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label={copied ? "Copied" : "Copy content"}
            title={copied ? "Copied" : "Copy"}
            className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex size-8 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:size-11"
          >
            {copied ? (
              <Check className="text-success size-4" strokeWidth={2} />
            ) : (
              <Copy className="size-3.5" strokeWidth={1.8} />
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                downloadSpec.filename,
                downloadSpec.content,
                downloadSpec.mime
              )
            }
            aria-label={`Download ${downloadSpec.filename}`}
            title={`Download ${downloadSpec.filename}`}
            className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex size-8 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:size-11"
          >
            <Download className="size-3.5" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() =>
              artifact.kind === "draft"
                ? openInOrlonCode({ prompt: body })
                : openInOrlonCode({
                    code: editedCode,
                    language,
                    title: artifact.title,
                  })
            }
            aria-label="Open in Orlon Code"
            title="Open in Orlon Code"
            className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex size-8 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:size-11"
          >
            <SquareTerminal className="size-4" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() => setWide((w) => !w)}
            aria-label={wide ? "Restore pane width" : "Widen canvas pane"}
            title={wide ? "Standard width" : "Wide canvas"}
            className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring hidden size-8 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:flex pointer-coarse:size-11 [@media(hover:hover)_and_(pointer:fine)]:flex"
          >
            {wide ? (
              <Minimize2 className="size-3.5" strokeWidth={1.8} />
            ) : (
              <Maximize2 className="size-3.5" strokeWidth={1.8} />
            )}
          </button>
          <button
            type="button"
            onClick={closeCanvas}
            aria-label="Close canvas"
            className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex size-8 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-[3px] pointer-coarse:size-11"
          >
            <X className="size-4" strokeWidth={1.8} />
          </button>
        </div>
      </header>

      {showPreviewPane && previewKind !== "markdown" && (
        <div className="border-border/50 bg-muted/25 flex shrink-0 items-center justify-between gap-2 border-b px-4 py-1.5 text-xs">
          <span className="text-muted-foreground">Sandboxed preview</span>
          <div className="flex items-center gap-0.5 rounded-lg p-0.5">
            {(["full", "tablet", "mobile"] as ViewportPreset[]).map((preset) => {
              const { label, Icon: PresetIcon } = VIEWPORT_WIDTHS[preset]
              const active = viewport === preset
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setViewport(preset)}
                  aria-pressed={active}
                  title={label}
                  className={cn(
                    "inline-flex min-h-6 items-center gap-1 rounded-md px-2 transition-colors pointer-coarse:min-h-11",
                    active
                      ? "bg-background text-foreground font-medium shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <PresetIcon className="size-3" strokeWidth={1.8} />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {artifact.kind === "draft" ? (
          <DraftCanvas
            subject={subject}
            body={body}
            onSubjectChange={setSubject}
            onBodyChange={setBody}
          />
        ) : !canPreview && viewMode === "preview" ? (
          <div className="p-4">
            <CodeBlockView
              code={editedCode}
              language={language}
              complete={true}
            />
          </div>
        ) : (
          <div
            className={cn(
              "h-full min-h-0",
              showEditorPane && showPreviewPane
                ? "grid grid-cols-1 lg:grid-cols-2"
                : "flex flex-col"
            )}
          >
            {showEditorPane && (
              <div
                className={cn(
                  "flex min-h-[260px] flex-1 flex-col p-4",
                  showPreviewPane &&
                    "border-border/50 border-b lg:border-r lg:border-b-0"
                )}
              >
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground font-mono uppercase">
                    {language || "source"}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {editedCode.split("\n").length} lines
                  </span>
                </div>
                <textarea
                  value={editedCode}
                  onChange={(e) => setEditedCode(e.target.value)}
                  spellCheck={false}
                  aria-label="Edit source code"
                  className="border-border/70 bg-card text-foreground focus:border-ring min-h-0 flex-1 resize-none rounded-xl border p-3.5 font-mono text-xs leading-relaxed outline-none"
                />
              </div>
            )}

            {showPreviewPane && (
              <div className="flex min-h-[260px] flex-1 justify-center overflow-auto p-4">
                {previewKind === "markdown" ? (
                  <div className="w-full max-w-2xl">
                    <Suspense fallback={<div className="text-sm whitespace-pre-wrap">{debouncedCode}</div>}>
                      <Markdown className="prose dark:prose-invert max-w-none text-sm" streaming={false}>
                        {debouncedCode}
                      </Markdown>
                    </Suspense>
                  </div>
                ) : (
                  <div
                    className={cn(
                      "flex w-full flex-col self-stretch transition-[max-width] duration-200",
                      viewport !== "full" &&
                        "border-border/70 bg-card/40 rounded-2xl border p-2 shadow-xs"
                    )}
                    style={{ maxWidth: VIEWPORT_WIDTHS[viewport].width }}
                  >
                    <AdaptiveFrame
                      fill
                      className="min-h-[240px] flex-1"
                      html={framePayload.html}
                      css={framePayload.css}
                      js={framePayload.js}
                      label={artifact.title}
                      onPrompt={(text) => void submitToChat(text)}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={sendCanvasEdit}
        className="border-border/60 flex shrink-0 items-center gap-2 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-3"
      >
        <input
          type="text"
          value={editPrompt}
          onChange={(e) => setEditPrompt(e.target.value)}
          placeholder="Ask Orlon to edit this…"
          aria-label="Ask Orlon to edit this"
          className="border-border/70 bg-card text-foreground placeholder:text-muted-foreground focus:border-ring min-h-9 min-w-0 flex-1 rounded-xl border px-3 text-base outline-none pointer-coarse:min-h-11 md:text-xs"
        />
        <button
          type="submit"
          disabled={!editPrompt.trim()}
          aria-label="Send edit request"
          className="bg-primary text-primary-foreground focus-visible:ring-ring flex size-9 shrink-0 items-center justify-center rounded-xl transition-opacity outline-none hover:opacity-90 focus-visible:ring-[3px] pointer-coarse:size-11 disabled:opacity-40"
        >
          <ArrowUp className="size-4" strokeWidth={2} />
        </button>
      </form>
    </motion.aside>
  )
}

export function CanvasPane() {
  const { artifact, closeCanvas } = useCanvas()

  // While the pane is open, mark the page so the app header steps aside on
  // wide screens: its title and account controls otherwise sat on top of the
  // pane's own header, covering its close button.
  useEffect(() => {
    if (!artifact) return
    const root = document.documentElement
    root.dataset.canvasOpen = "true"
    return () => {
      delete root.dataset.canvasOpen
    }
  }, [artifact])

  useEffect(() => {
    if (!artifact) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return
      // Escape inside an editor field means "stop editing", not "discard the
      // session": only close when focus is outside an editable element.
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "TEXTAREA" ||
          target.tagName === "INPUT" ||
          target.isContentEditable)
      )
        return
      e.preventDefault()
      closeCanvas()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [artifact, closeCanvas])

  // Full-content hash: two artifacts that share a title and a 48-char prefix
  // must not reuse one session (and its stale edits) for the other.
  const hashContent = (value: string) => {
    let hash = 0
    for (let i = 0; i < value.length; i++) {
      hash = (hash * 31 + value.charCodeAt(i)) | 0
    }
    return `${value.length}:${(hash >>> 0).toString(36)}`
  }
  const sessionKey = artifact
    ? artifact.kind === "draft"
      ? `draft:${artifact.title}:${hashContent(artifact.body)}`
      : artifact.kind === "adaptive"
        ? `adaptive:${artifact.title}:${hashContent(artifact.html)}:${hashContent(artifact.css ?? "")}:${hashContent(artifact.js ?? "")}`
        : `code:${artifact.title}:${artifact.language ?? ""}:${hashContent(artifact.code)}`
    : "empty"

  return (
    <AnimatePresence>
      {artifact && (
        <CanvasSession
          key={sessionKey}
          artifact={artifact}
          closeCanvas={closeCanvas}
        />
      )}
    </AnimatePresence>
  )
}
