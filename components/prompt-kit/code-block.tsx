"use client"

import { SuccessCheck } from "@/app/components/chat/success-check"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import { copyText } from "@/lib/clipboard"
import { useCanvas } from "@/lib/orlon-ui/canvas"
import { previewKindFor } from "@/lib/orlon-ui/canvas-preview"
import { openInOrlonCode } from "@/lib/orlon-code-handoff"
import { cn } from "@/lib/utils"
import {
  ChevronDown,
  Copy,
  Download,
  Ellipsis,
  PanelRight,
  Play,
  SquareTerminal,
  WrapText,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import React, { memo, useMemo, useState } from "react"
import type { ThemedToken } from "shiki"
import dynamic from "next/dynamic"
import type { Highlighted } from "./code-tokenizer"

/* ---------- Languages ---------- */

const ALIASES: Record<string, string> = {
  js: "javascript",
  jsx: "jsx",
  ts: "typescript",
  tsx: "tsx",
  py: "python",
  rb: "ruby",
  rs: "rust",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  console: "bash",
  yml: "yaml",
  "c++": "cpp",
  cs: "csharp",
  "c#": "csharp",
  md: "markdown",
  docker: "dockerfile",
  kt: "kotlin",
  golang: "go",
  htm: "html",
  ps1: "powershell",
  text: "text",
  txt: "text",
  plaintext: "text",
}

const LABELS: Record<string, string> = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  tsx: "TSX",
  jsx: "JSX",
  python: "Python",
  html: "HTML",
  css: "CSS",
  rust: "Rust",
  go: "Go",
  java: "Java",
  c: "C",
  cpp: "C++",
  csharp: "C#",
  bash: "Bash",
  sql: "SQL",
  json: "JSON",
  yaml: "YAML",
  toml: "TOML",
  xml: "XML",
  markdown: "Markdown",
  dockerfile: "Dockerfile",
  diff: "Diff",
  ruby: "Ruby",
  php: "PHP",
  swift: "Swift",
  kotlin: "Kotlin",
  powershell: "PowerShell",
  graphql: "GraphQL",
  svelte: "Svelte",
  vue: "Vue",
  scss: "SCSS",
  text: "Text",
}

const EXTENSIONS: Record<string, string> = {
  javascript: "js",
  typescript: "ts",
  tsx: "tsx",
  jsx: "jsx",
  python: "py",
  html: "html",
  css: "css",
  rust: "rs",
  go: "go",
  java: "java",
  c: "c",
  cpp: "cpp",
  csharp: "cs",
  bash: "sh",
  sql: "sql",
  json: "json",
  yaml: "yaml",
  toml: "toml",
  xml: "xml",
  markdown: "md",
  dockerfile: "Dockerfile",
}

export function normalizeLanguage(raw?: string) {
  const name = (raw || "").toLowerCase().trim()
  return ALIASES[name] ?? (name || "text")
}

/** Text from whatever react-markdown hands a code element. */
export function codeText(children: React.ReactNode): string {
  if (typeof children === "string") return children
  if (Array.isArray(children)) return children.map(codeText).join("")
  if (children == null || typeof children === "boolean") return ""
  if (typeof children === "number") return String(children)
  return ""
}

/* ---------- Highlighting ---------- */

// Browser only: keeps Shiki (about 9 MB) out of the server bundle. See
// code-tokenizer.tsx.
const CodeTokenizer = dynamic(() => import("./code-tokenizer"), { ssr: false })

const Line = memo(function Line({ tokens }: { tokens: ThemedToken[] }) {
  return (
    <span className="block min-h-[1lh]">
      {tokens.map((token, i) => (
        <span
          key={i}
          style={token.htmlStyle as React.CSSProperties}
          className="text-(--shiki-light) dark:text-(--shiki-dark)"
        >
          {token.content}
        </span>
      ))}
    </span>
  )
})

/**
 * Both plain and highlighted code use the same line boxes. Highlight after
 * the fence closes so partial tokens cannot move lines during streaming.
 */
const CodeBody = memo(function CodeBody({
  code,
  language,
  complete,
  wrap = false,
}: {
  code: string
  language: string
  complete: boolean
  wrap?: boolean
}) {
  const [done, setDone] = useState<Highlighted | null>(null)

  const highlighted = complete && done?.code === code ? done.lines : null

  return (
    <pre
      tabIndex={wrap ? undefined : 0}
      role="region"
      aria-label={wrap ? undefined : "Code, scrollable"}
      className={cn(
        "m-0 min-w-0 max-w-full bg-transparent px-4 py-3.5 font-mono text-[13px] leading-[1.65] [tab-size:2]",
        wrap
          ? "whitespace-pre-wrap [overflow-wrap:anywhere]"
          : "overflow-x-auto overscroll-x-contain whitespace-pre [scrollbar-width:thin]"
      )}
    >
      {complete ? (
        <CodeTokenizer code={code} language={language} onTokens={setDone} />
      ) : null}
      <code className="block w-fit min-w-full">
        {highlighted
          ? highlighted.map((tokens, i) => <Line key={i} tokens={tokens} />)
          : code.split("\n").map((line, i) => (
              <span key={i} className="text-foreground/85 block min-h-[1lh]">{line}</span>
            ))}
      </code>
    </pre>
  )
})

/* ---------- The block ---------- */

const COLLAPSE_AFTER = 24
const HEADER_BTN =
  "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.06] focus-visible:ring-ring inline-flex h-10 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset pointer-coarse:min-h-11 [@media(hover:hover)_and_(pointer:fine)]:h-7"

export function CodeBlockView({
  code,
  language: rawLanguage,
  complete = true,
}: {
  code: string
  language?: string
  complete?: boolean
}) {
  const language = normalizeLanguage(rawLanguage)
  const label = LABELS[language] ?? rawLanguage ?? "Code"
  const [copied, setCopied] = useState(false)
  const [wrap, setWrap] = useState(false)
  const [expanded, setExpanded] = useState(!complete)
  const text = code.replace(/\n$/, "")
  const lineCount = useMemo(() => text.split("\n").length, [text])
  const collapsible = complete && lineCount > COLLAPSE_AFTER + 6
  const { openCanvas } = useCanvas()
  const collapsed = collapsible && !expanded
  const previewKind = complete ? previewKindFor(language, text) : null
  const preview = () =>
    openCanvas({
      kind: "code",
      title:
        previewKind === "svg"
          ? "SVG preview"
          : previewKind === "markdown"
            ? "Markdown preview"
            : "HTML preview",
      language,
      code: text,
      initialView: "preview",
    })

  const copy = async () => {
    if (await copyText(text)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } else {
      toast({ title: "Couldn't copy the code.", status: "error" })
    }
  }

  const download = () => {
    const ext = EXTENSIONS[language] ?? "txt"
    const name = ext === "Dockerfile" ? "Dockerfile" : `snippet.${ext}`
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }))
    const a = document.createElement("a")
    a.href = url
    a.download = name
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1500)
  }

  return (
    <div className="not-prose border-(--edge) bg-card/95 my-4 min-w-0 max-w-full overflow-hidden rounded-2xl border shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_4px_16px_-6px_rgb(0_0_0/0.08)] dark:border-white/[0.09] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.055),0_12px_30px_-16px_rgb(0_0_0/0.65)]">
      <div className="border-(--edge) bg-foreground/[0.035] flex min-h-10 items-center justify-between border-b pr-1.5 pl-3.5 sm:min-h-9 sm:pl-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-muted-foreground min-w-0 truncate font-mono text-[11.5px] font-medium tracking-wide">
            {label}
          </span>
          {lineCount > 1 && (
            <span className="text-muted-foreground/50 shrink-0 text-[11px] tabular-nums">
              {lineCount} lines
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {previewKind && (
            <button
              type="button"
              onClick={preview}
              aria-label="Preview"
              title="Preview in Canvas"
              className={cn(HEADER_BTN, "gap-1.5 px-2 text-xs active:scale-[0.96]")}
            >
              <Play className="size-3.5" strokeWidth={1.8} />
              Preview
            </button>
          )}
          <button
            type="button"
            onClick={() => setWrap((w) => !w)}
            aria-pressed={wrap}
            aria-label={wrap ? "Disable line wrap" : "Wrap lines"}
            title={wrap ? "Disable line wrap" : "Wrap lines"}
            className={cn(
              HEADER_BTN,
              "w-10 active:scale-[0.95] pointer-coarse:w-11 [@media(hover:hover)_and_(pointer:fine)]:w-7",
              wrap && "bg-foreground/[0.08] text-foreground"
            )}
          >
            <WrapText className="size-3.5" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={copy}
            data-icon-motion={copied ? "none" : "copy"}
            aria-label={copied ? "Copied" : "Copy code"}
            className={cn(HEADER_BTN, "min-w-[4.5rem] gap-1.5 px-2 text-xs active:scale-[0.96]")}
          >
            {copied ? (
              <SuccessCheck />
            ) : (
              <Copy className="size-3.5" strokeWidth={1.8} />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="More code actions"
                className={cn(
                  HEADER_BTN,
                  "data-[state=open]:bg-foreground/[0.08] w-10 pointer-coarse:w-11 [@media(hover:hover)_and_(pointer:fine)]:w-7"
                )}
              >
                <Ellipsis className="size-3.5" strokeWidth={1.8} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onSelect={download}>
                <Download className="size-4" strokeWidth={1.8} />
                Download
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  openCanvas({
                    kind: "code",
                    title: label || "Code",
                    language,
                    code: text,
                  })
                }
              >
                <PanelRight className="size-4" strokeWidth={1.8} />
                Open in Canvas
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  openInOrlonCode({
                    code: text,
                    language,
                    title: label,
                  })
                }
              >
                <SquareTerminal className="size-4" strokeWidth={1.8} />
                Open in Orlon Code
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div
        className={cn(
          "relative min-w-0 max-w-full overflow-x-hidden",
          collapsed && "max-h-[calc(24*1.65*13px+28px)] overflow-y-hidden"
        )}
      >
        <CodeBody code={text} language={language} complete={complete} wrap={wrap} />
        <AnimatePresence>
          {collapsed && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="from-card via-card/75 pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t to-transparent"
            />
          )}
        </AnimatePresence>
      </div>
      {collapsible && (
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="text-muted-foreground hover:text-foreground hover:bg-foreground/[0.04] border-border/50 flex h-8 w-full items-center justify-center gap-1.5 border-t text-xs transition-colors pointer-coarse:min-h-11"
        >
          {expanded ? "Show less" : `Show all ${lineCount} lines`}
          <ChevronDown
            className={cn(
              "size-3.5 transition-transform",
              expanded && "rotate-180"
            )}
            strokeWidth={1.8}
          />
        </button>
      )}
    </div>
  )
}

/* Kept for any other callers of the original prompt-kit pieces. */
export function CodeBlock({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "not-prose border-border bg-card text-card-foreground flex w-full flex-col overflow-clip rounded-xl border",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}
