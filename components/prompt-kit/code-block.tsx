"use client"

import { SuccessCheck } from "@/app/components/chat/success-check"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import { copyText } from "@/lib/clipboard"
import { useCanvas } from "@/lib/orlon-ui/canvas"
import { openInOrlonCode } from "@/lib/orlon-code-handoff"
import { cn } from "@/lib/utils"
import {
  ChevronDown,
  Copy,
  Download,
  Ellipsis,
  PanelRight,
  SquareTerminal,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import React, { memo, useEffect, useMemo, useState } from "react"
import type { ThemedToken } from "shiki"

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

type Highlighted = { code: string; lines: ThemedToken[][] }

/**
 * Tokens with both themes' colours (as CSS variables), so switching Light,
 * Dark or AMOLED never re-highlights. Unknown languages are plain text.
 */
async function tokenize(code: string, language: string): Promise<Highlighted> {
  const { codeToTokens, bundledLanguages } = await import("shiki")
  const lang = language in bundledLanguages ? language : "text"
  const result = await codeToTokens(code, {
    lang: lang as never,
    themes: { light: "github-light", dark: "github-dark" },
    defaultColor: false,
  })
  return { code, lines: result.tokens }
}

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
  wrap,
  complete,
}: {
  code: string
  language: string
  wrap: boolean
  complete: boolean
}) {
  const [done, setDone] = useState<Highlighted | null>(null)

  useEffect(() => {
    if (!complete) return
    let cancelled = false
    void tokenize(code, language)
      .then((highlighted) => !cancelled && setDone(highlighted))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [code, complete, language])

  const highlighted = complete && done?.code === code ? done.lines : null

  return (
    <pre
      className={cn(
        "m-0 bg-transparent px-4 py-3.5 font-mono text-[13px] leading-[1.6]",
        wrap ? "break-words whitespace-pre-wrap" : "whitespace-pre"
      )}
    >
      <code>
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
    <div className="not-prose border-border/65 bg-card my-4 min-w-0 max-w-full overflow-hidden rounded-xl border">
      <div className="border-border/55 bg-muted/30 flex min-h-11 items-center justify-between border-b pr-1 pl-3.5 sm:pl-4">
        <span className="text-muted-foreground min-w-0 truncate font-mono text-xs">{label}</span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={copy}
            data-icon-motion={copied ? "none" : "copy"}
            aria-label={copied ? "Copied" : "Copy code"}
            className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring inline-flex h-11 min-w-[4.75rem] items-center justify-center gap-1.5 rounded-lg px-2 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset sm:h-8"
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
                className="text-muted-foreground hover:text-foreground hover:bg-accent data-[state=open]:bg-accent focus-visible:ring-ring grid size-11 place-items-center rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset sm:size-8"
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
              <DropdownMenuCheckboxItem
                checked={wrap}
                onCheckedChange={setWrap}
              >
                Wrap lines
              </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div
        className={cn(
          "relative min-w-0 overflow-x-auto overscroll-x-contain [scrollbar-width:thin]",
          collapsed && "max-h-[calc(24*1.6*13px+28px)] overflow-y-hidden"
        )}
      >
        <CodeBody code={text} language={language} wrap={wrap} complete={complete} />
        <AnimatePresence>
          {collapsed && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="from-card pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t to-transparent"
            />
          )}
        </AnimatePresence>
      </div>
      {collapsible && (
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="text-muted-foreground hover:text-foreground hover:bg-accent border-border/60 flex h-8 w-full items-center justify-center gap-1 border-t text-xs transition-colors"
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
