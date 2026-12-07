"use client"

import { CodeBlockView } from "@/components/prompt-kit/code-block"
import { toast } from "@/components/ui/toast"
import { copyText } from "@/lib/clipboard"
import { EASE_STANDARD } from "@/lib/motion"
import { openInOrlonCode } from "@/lib/orlon-code-handoff"
import { submitToChat } from "@/lib/orlon-ui/actions"
import { useCanvas, type CanvasArtifact } from "@/lib/orlon-ui/canvas"
import { AdaptiveFrame } from "@/lib/orlon-ui/sandbox/adaptive-frame"
import {
  ArrowUp,
  Check,
  Code2,
  Copy,
  Download,
  FileText,
  Sparkles,
  SquareTerminal,
  X,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useEffect, useState } from "react"

function DraftCanvas({
  artifact,
}: {
  artifact: Extract<CanvasArtifact, { kind: "draft" }>
}) {
  const [subject, setSubject] = useState(artifact.subject ?? "")
  const [body, setBody] = useState(artifact.body)
  const [copied, setCopied] = useState(false)

  const copyAll = async () => {
    const text = subject ? `Subject: ${subject}\n\n${body}` : body
    if (await copyText(text)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } else {
      toast({ title: "Couldn't copy that.", status: "error" })
    }
  }

  const downloadDraft = () => {
    const text = subject ? `Subject: ${subject}\n\n${body}` : body
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${(artifact.title || "draft").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      {artifact.subject !== undefined && (
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs">Subject</span>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="border-border/70 bg-card text-foreground focus:border-ring rounded-xl border px-3 py-2 text-sm outline-none"
          />
        </label>
      )}
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className="border-border/70 bg-card text-foreground focus:border-ring min-h-0 flex-1 resize-none rounded-xl border p-3.5 text-sm leading-relaxed outline-none"
        aria-label="Draft content"
      />
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={downloadDraft}
          className="border-border/70 bg-card hover:bg-accent text-foreground inline-flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors"
        >
          <Download className="size-3.5" strokeWidth={1.8} />
          Download
        </button>
        <button
          type="button"
          onClick={() => void copyAll()}
          className="bg-primary text-primary-foreground inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-opacity hover:opacity-90"
        >
          {copied ? (
            <Check className="size-3.5" strokeWidth={2} />
          ) : (
            <Copy className="size-3.5" strokeWidth={1.8} />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  )
}

export function CanvasPane() {
  const { artifact, closeCanvas } = useCanvas()
  const [editPrompt, setEditPrompt] = useState("")
  const [showSource, setShowSource] = useState(false)

  // Each artifact opens on its natural view: a preview renders, code reads.
  useEffect(() => setShowSource(false), [artifact])

  // Source behind the current view, for the Preview/Code switch and handoff.
  const source =
    artifact?.kind === "adaptive"
      ? artifact.source
      : artifact?.kind === "code"
        ? { code: artifact.code, language: artifact.language }
        : undefined
  const runnable =
    artifact?.kind === "adaptive" ||
    (artifact?.kind === "code" &&
      /^(html|svg)$/i.test(artifact.language ?? ""))
  const canToggle = Boolean(source && runnable)
  const previewing =
    artifact?.kind === "adaptive" ? !showSource : canToggle && showSource

  useEffect(() => {
    if (!artifact) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return
      e.preventDefault()
      closeCanvas()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [artifact, closeCanvas])

  const sendCanvasEdit = (e: React.FormEvent) => {
    e.preventDefault()
    const prompt = editPrompt.trim()
    if (!prompt || !artifact) return
    setEditPrompt("")
    void submitToChat(`Update "${artifact.title}": ${prompt}`)
  }

  const Icon =
    artifact?.kind === "adaptive"
      ? Sparkles
      : artifact?.kind === "code"
        ? Code2
        : FileText

  return (
    <AnimatePresence>
      {artifact && (
        <motion.aside
          key="orlon-canvas-pane"
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 24 }}
          transition={{ duration: 0.22, ease: EASE_STANDARD }}
          aria-label={artifact.title}
          className="border-border/60 bg-background fixed inset-0 z-(--z-dialog) flex flex-col md:static md:z-auto md:h-full md:w-[46%] md:max-w-[640px] md:min-w-[360px] md:shrink-0 md:border-l"
        >
          <header className="border-border/60 flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4">
            <div className="flex min-w-0 items-center gap-2">
              <span className="bg-muted text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-lg">
                <Icon className="size-3.5" strokeWidth={1.8} />
              </span>
              <span className="truncate text-sm font-medium text-foreground">
                {artifact.title}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {canToggle && (
                <div className="bg-muted/70 mr-1 flex h-7 items-center rounded-lg p-0.5 text-xs">
                  {(["Preview", "Code"] as const).map((label) => {
                    const active = (label === "Preview") === previewing
                    return (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setShowSource(
                            artifact.kind === "adaptive"
                              ? label === "Code"
                              : label === "Preview"
                          )
                        }
                        className={
                          active
                            ? "bg-background text-foreground h-6 rounded-md px-2.5 font-medium shadow-sm"
                            : "text-muted-foreground hover:text-foreground h-6 rounded-md px-2.5"
                        }
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              )}
              {(source || artifact.kind === "draft") && (
                <button
                  type="button"
                  onClick={() =>
                    source
                      ? openInOrlonCode({
                          code: source.code,
                          language: source.language,
                          title: artifact.title,
                        })
                      : artifact.kind === "draft"
                        ? openInOrlonCode({ prompt: artifact.body })
                        : undefined
                  }
                  aria-label="Open in Orlon Code"
                  title="Open in Orlon Code"
                  className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex size-8 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-[3px]"
                >
                  <SquareTerminal className="size-4" strokeWidth={1.8} />
                </button>
              )}
              <button
                type="button"
                onClick={closeCanvas}
                aria-label="Close canvas"
                className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex size-8 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-[3px]"
              >
                <X className="size-4" strokeWidth={1.8} />
              </button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {previewing && (artifact.kind === "adaptive" || source) && (
              <div className="p-4">
                <AdaptiveFrame
                  html={artifact.kind === "adaptive" ? artifact.html : source!.code}
                  css={artifact.kind === "adaptive" ? artifact.css : undefined}
                  js={artifact.kind === "adaptive" ? artifact.js : undefined}
                  label={artifact.title}
                  onPrompt={(text) => void submitToChat(text)}
                />
              </div>
            )}
            {!previewing && source && (
              <div className="p-4">
                <CodeBlockView
                  code={source.code}
                  language={source.language}
                  complete={true}
                />
              </div>
            )}
            {artifact.kind === "draft" && (
              <DraftCanvas
                key={`${artifact.title}-${artifact.body.slice(0, 24)}`}
                artifact={artifact}
              />
            )}
          </div>

          <form
            onSubmit={sendCanvasEdit}
            className="border-border/60 flex shrink-0 items-center gap-2 border-t p-3"
          >
            <input
              type="text"
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              placeholder="Ask Orlon to edit this…"
              aria-label="Ask Orlon to edit this"
              className="border-border/70 bg-card text-foreground placeholder:text-muted-foreground focus:border-ring h-9 min-w-0 flex-1 rounded-xl border px-3 text-xs outline-none"
            />
            <button
              type="submit"
              disabled={!editPrompt.trim()}
              aria-label="Send edit request"
              className="bg-primary text-primary-foreground flex size-9 shrink-0 items-center justify-center rounded-xl transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <ArrowUp className="size-4" strokeWidth={2} />
            </button>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
