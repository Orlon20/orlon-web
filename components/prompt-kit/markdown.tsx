"use client"

import { LinkMarkdown } from "@/app/components/chat/link-markdown"
import { CitationChip } from "@/app/components/chat/search-activity"
import { hasOpenCodeFence, MessageSource, prepareMarkdown, WRITING_FENCE_LANGS } from "@/lib/message-format"
import { cn } from "@/lib/utils"
import { marked } from "marked"
import { ComponentProps, memo, useId, useMemo, useRef } from "react"
import ReactMarkdown, { Components } from "react-markdown"
import rehypeKatex from "rehype-katex"
import remarkBreaks from "remark-breaks"
import remarkGfm from "remark-gfm"
import remarkMath from "remark-math"
import { remarkBr } from "@/lib/markdown/remark-br"
import { rehypeStreamWords } from "@/lib/markdown/rehype-stream-words"
import "katex/dist/katex.min.css"
import { AdaptiveBlock } from "@/app/components/orlon-ui/adaptive-block"
import { OrlonUiBlock } from "@/app/components/orlon-ui/orlon-ui-block"
import { isInlineModelBlock, parseInlineModel3D } from "@/lib/create3d/inspect"
import { submitToChat } from "@/lib/orlon-ui/actions"
import { isAdaptiveBlock } from "@/lib/orlon-ui/adaptive"
import { isUiBlock } from "@/lib/orlon-ui/schema"
import { useSmartUiScope } from "@/lib/orlon-ui/scope"
import { copyText } from "@/lib/clipboard"
import { toast } from "@/components/ui/toast"
import { useCanvas } from "@/lib/orlon-ui/canvas"
import { Box, Check, Copy, Images, Loader2, Maximize2 } from "lucide-react"
import dynamic from "next/dynamic"
import { createContext, useContext, useEffect, useState } from "react"
import { CodeBlockView, codeText } from "../prompt-kit/code-block"

const LazyInlineModel3D = dynamic(
  () => import("@/app/components/chat/inline-model3d").then((m) => m.InlineModel3D),
  { ssr: false }
)

const BlockComplete = createContext(true)
function OrlonUiFromContext({ source }: { source: string }) {
  return <OrlonUiBlock source={source} complete={useContext(BlockComplete)} />
}
function AdaptiveFromContext({ source }: { source: string }) {
  return <AdaptiveBlock source={source} complete={useContext(BlockComplete)} />
}
function OrlonModel3DFromContext({
  source,
  language,
}: {
  source: string
  language?: string
}) {
  const complete = useContext(BlockComplete)
  const parsed = useMemo(() => parseInlineModel3D(source), [source])
  if (!complete) {
    return (
      <div aria-busy="true" className="bg-card/60 border-border/70 my-2.5 flex items-center gap-2 rounded-2xl border px-3.5 py-3 text-xs">
        <Box className="text-primary size-4 shrink-0" strokeWidth={1.8} />
        <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
        <span className="shimmer-text">Assembling 3D model…</span>
      </div>
    )
  }
  if (!parsed) {
    return <FencedCode code={source} language={language} />
  }
  return (
    <LazyInlineModel3D
      model={{
        id: parsed.id ?? null,
        name: parsed.name,
        partCount: parsed.parts.length,
        parts: parsed.parts,
      }}
    />
  )
}
function OrlonImagesFromContext({ source }: { source: string }) {
  const complete = useContext(BlockComplete)
  const scope = useSmartUiScope()
  const parsed = useMemo(() => {
    try {
      const data = JSON.parse(source) as {
        query?: unknown
        title?: unknown
        count?: unknown
      }
      const query = typeof data?.query === "string" ? data.query.trim() : ""
      const title = typeof data?.title === "string" ? data.title.trim() : ""
      const count =
        typeof data?.count === "number" && Number.isFinite(data.count)
          ? Math.min(6, Math.max(1, Math.round(data.count)))
          : 6
      return query
        ? {
            query: query.slice(0, 200),
            title: title.slice(0, 80),
            count,
          }
        : null
    } catch {
      return null
    }
  }, [source])

  const [results, setResults] = useState<
    Array<{ url: string; caption?: string; alt?: string; source?: string | null }> | null
  >(null)

  useEffect(() => {
    if (!complete || !parsed) return
    const controller = new AbortController()
    const url = `/api/orlon/images/search?q=${encodeURIComponent(parsed.query)}&limit=${parsed.count}`
    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data: { items?: unknown[] }) => {
        if (!controller.signal.aborted) {
          setResults(
            Array.isArray(data.items)
              ? (data.items as Array<{
                  url: string
                  caption?: string
                  alt?: string
                  source?: string | null
                }>)
              : []
          )
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setResults([])
      })
    return () => controller.abort()
  }, [complete, parsed])

  if (!parsed) {
    if (!complete) {
      return (
        <div className="not-prose bg-card/60 border-border/65 text-muted-foreground my-4 flex h-20 items-center justify-center gap-2 rounded-2xl border text-sm">
          <Loader2 className="size-4 animate-spin" strokeWidth={2} />
          <span className="shimmer-text">Searching images</span>
        </div>
      )
    }
    return null
  }

  if (results === null) {
    return (
      <div aria-busy="true" className="not-prose bg-card/45 border-border/50 text-muted-foreground my-4 flex h-36 items-center justify-center gap-2 rounded-2xl border text-sm">
        <Loader2 className="size-4 animate-spin" strokeWidth={2} />
        <span className="shimmer-text">Finding {parsed.title || parsed.query}</span>
      </div>
    )
  }

  if (results.length > 0) {
    return (
      <OrlonUiBlock
        complete={true}
        source={JSON.stringify({
          v: 1,
          type: "gallery",
          title: parsed.title,
          items: results,
        })}
      />
    )
  }

  return (
    <div className="not-prose bg-card border-border/60 my-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-xl">
          <Images className="size-4" strokeWidth={1.8} />
        </span>
        <div className="min-w-0">
          <p className="text-foreground truncate text-sm font-medium">
            {parsed.title || "Image request"}
          </p>
          <p className="text-muted-foreground truncate text-xs">
            {parsed.query}
          </p>
        </div>
      </div>
      {scope.live && (
        <button
          type="button"
          onClick={() =>
            void submitToChat(`Generate an image of ${parsed.query}`)
          }
          className="bg-primary text-primary-foreground focus-visible:ring-ring inline-flex h-8 shrink-0 items-center rounded-xl px-3 text-xs font-medium transition-opacity outline-none hover:opacity-90 focus-visible:ring-[3px] pointer-coarse:min-h-11"
        >
          Generate image
        </button>
      )}
    </div>
  )
}

export type MarkdownProps = {
  children: string
  id?: string
  className?: string
  components?: Partial<Components>
  sources?: MessageSource[]
  streaming?: boolean
}

const remarkPlugins = [remarkGfm, remarkBreaks, remarkMath, remarkBr]
// Malformed TeX shows as its source text instead of throwing and blanking the whole message.
const rehypePlugins: NonNullable<
  ComponentProps<typeof ReactMarkdown>["rehypePlugins"]
> = [[rehypeKatex, { throwOnError: false, strict: "ignore" }]]
// The streaming block also wraps words so new ones can fade in.
const streamingRehypePlugins: typeof rehypePlugins = [...rehypePlugins, rehypeStreamWords]

function parseMarkdownIntoBlocks(markdown: string) {
  let offset = 0
  return marked.lexer(markdown).flatMap((token) => {
    const start = offset
    offset += token.raw.length
    return token.type === "space" ? [] : [{ start, content: token.raw }]
  })
}

const WRITING_ACTION = "text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring inline-flex h-11 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset sm:h-8"

function WritingCard({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const { openCanvas } = useCanvas()
  const text = code.replace(/\n$/, "")

  const copy = async () => {
    if (await copyText(text)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } else {
      toast({ title: "Couldn't copy the text.", status: "error" })
    }
  }

  return (
    <div className="not-prose border-border/65 bg-card my-4 min-w-0 max-w-full overflow-hidden rounded-xl border">
      <div className="border-border/55 bg-muted/30 flex min-h-11 items-center justify-between border-b pr-1 pl-3.5 sm:pl-4">
        <span className="text-muted-foreground text-xs font-medium">
          Writing
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={copy}
            aria-label={copied ? "Copied" : "Copy text"}
            className={cn(WRITING_ACTION, "min-w-[4.75rem] gap-1.5 px-2 text-xs")}
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-500" strokeWidth={2} />
            ) : (
              <Copy className="size-3.5" strokeWidth={1.8} />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
          <button
            type="button"
            onClick={() =>
              openCanvas({
                kind: "draft",
                title: "Writing",
                body: text,
              })
            }
            aria-label="Expand in Canvas"
            className={cn(WRITING_ACTION, "w-11 sm:w-8")}
          >
            <Maximize2 className="size-3.5" strokeWidth={1.8} />
          </button>
        </div>
      </div>
      <div className="orlon-writing-card text-foreground/90 min-w-0 px-3.5 py-3.5 text-[14.5px] leading-[1.65] [overflow-wrap:anywhere] sm:px-4 sm:py-4">
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={rehypePlugins}
          components={WRITING_COMPONENTS}
        >
          {text}
        </ReactMarkdown>
      </div>
    </div>
  )
}

function FencedCode({ code, language }: { code: string; language?: string }) {
  const complete = useContext(BlockComplete)
  if (language && WRITING_FENCE_LANGS.has(language.toLowerCase())) {
    return <WritingCard code={code} />
  }
  return <CodeBlockView code={code} language={language} complete={complete} />
}

const WRITING_COMPONENTS: Partial<Components> = {
  pre: function WritingPre({ children }) {
    return (
      <pre className="border-border/65 bg-background/65 my-3 max-w-full overflow-x-auto overscroll-x-contain rounded-lg border px-3 py-2.5 font-mono text-[13px] leading-relaxed whitespace-pre [scrollbar-width:thin]">
        {children}
      </pre>
    )
  },
}

const INITIAL_COMPONENTS: Partial<Components> = {
  code: function CodeComponent({ className, children, ...props }) {
    const isInline =
      !props.node?.position?.start.line ||
      props.node?.position?.start.line === props.node?.position?.end.line

    if (isInline) {
      return (
        <code
          className={cn(
            "bg-foreground/[0.07] text-foreground rounded-md px-1.5 py-0.5 font-mono text-[0.875em] font-medium",
            className
          )}
          {...props}
        >
          {children}
        </code>
      )
    }

    const language = className?.match(/language-([\w+#-]+)/)?.[1]
    const langLower = language?.toLowerCase()
    if (langLower === "orlon-images" || langLower === "orlon_images") {
      return <OrlonImagesFromContext source={codeText(children)} />
    }
    if (isInlineModelBlock(language)) {
      return (
        <OrlonModel3DFromContext
          source={codeText(children)}
          language={language}
        />
      )
    }
    // Adaptive UI: generated markup, styles and script, sealed in a sandbox.
    // Checked before the native pieces because it is a different contract.
    if (isAdaptiveBlock(language)) {
      return <AdaptiveFromContext source={codeText(children)} />
    }
    // Intelligent UI: validated, native components instead of raw JSON,
    // also when the model fenced the spec as plain json.
    if (isUiBlock(language, codeText(children))) {
      // Photos from the web ("type":"images") are the same piece as an
      // orlon-images block, written the worker's way.
      if (/^\s*\{[^}]{0,40}"type"\s*:\s*"images"/.test(codeText(children)))
        return <OrlonImagesFromContext source={codeText(children)} />
      return <OrlonUiFromContext source={codeText(children)} />
    }
    // Streaming-safe: the block mounts once its fence opens and grows in
    // place; code text is always a string, whatever markdown hands over.
    return <FencedCode code={codeText(children)} language={language} />
  },
  a: function AComponent({ href, children, ...props }) {
    if (!href) return <span {...props}>{children}</span>
    // A citation the reply wrote as [n], linked to its source.
    const label =
      typeof children === "string"
        ? children
        : Array.isArray(children) &&
            children.length === 1 &&
            typeof children[0] === "string"
          ? children[0]
          : null
    if (label && /^\d{1,2}$/.test(label) && /^https?:\/\//.test(href)) {
      return <CitationChip n={Number(label)} href={href} />
    }

    return (
      <LinkMarkdown href={href} {...props}>
        {children}
      </LinkMarkdown>
    )
  },
  img: function ImgComponent({ src, alt, className, ...props }) {
    const [failed, setFailed] = useState(false)
    if (
      typeof src !== "string" ||
      !/^(?:https?:\/\/|data:image\/|\/)/i.test(src)
    ) {
      return null
    }
    if (failed) {
      const fallbackQuery = typeof alt === "string" ? alt.trim() : ""
      if (fallbackQuery && src.startsWith("https://")) {
        return (
          <OrlonImagesFromContext
            source={JSON.stringify({ query: fallbackQuery, count: 2 })}
          />
        )
      }
      return null
    }
    return (
      // eslint-disable-next-line @next/next/no-img-element -- model-referenced remote or data images
      <img
        src={src}
        alt={alt || ""}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={cn("my-3 h-auto max-h-96 w-auto max-w-full rounded-xl object-contain", className)}
        {...props}
      />
    )
  },
  pre: function PreComponent({ children }) {
    return <>{children}</>
  },
  // Header cells carry their column scope explicitly: browsers infer it,
  // but assistive tech announces "column header" only with scope set.
  // `node` is react-markdown's syntax tree, not a DOM attribute.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  th: function ThComponent({ children, node, ...props }) {
    return (
      <th scope="col" {...props}>
        {children}
      </th>
    )
  },
  // Tables read as part of the answer: no outer card, just a header rule and
  // row separators. They scroll inside their own width on a narrow phone.
  // `node` is react-markdown's syntax tree, not a DOM attribute.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  table: function TableComponent({ children, node, ...props }) {
    return (
      <div
        tabIndex={0}
        role="region"
        aria-label="Table, scrollable"
        className="orlon-table not-prose border-border my-5 overflow-x-auto overscroll-x-contain rounded-xl border focus-visible:outline-2 focus-visible:outline-ring"
      >
        <table
          {...props}
          style={{ display: "table" }}
          className="[&_thead]:bg-foreground/[0.045] [&_thead]:border-border [&_tbody_tr+tr]:border-border/70 [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-foreground/[0.025] [&_td]:text-foreground/85 [&_td:first-child]:text-foreground w-full border-collapse text-left text-[0.875rem] leading-[1.45] tabular-nums [&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_td:first-child]:font-medium [&_th]:text-foreground/70 [&_th]:px-4 [&_th]:py-2.5 [&_th]:align-bottom [&_th]:text-[0.8125rem] [&_th]:font-medium [&_th]:whitespace-nowrap [&_thead]:border-b [&_tbody_tr+tr]:border-t"
        >
          {children}
        </table>
      </div>
    )
  },
}

const MemoizedMarkdownBlock = memo(
  function MarkdownBlock({
    content,
    components = INITIAL_COMPONENTS,
    streaming = false,
  }: {
    content: string
    components?: Partial<Components>
    streaming?: boolean
  }) {
    // Whether this block's code fence has closed (or the reply is done).
    const complete = !streaming || !hasOpenCodeFence(content)
    return (
      <BlockComplete.Provider value={complete}>
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={streaming ? streamingRehypePlugins : rehypePlugins}
          components={components}
        >
          {content}
        </ReactMarkdown>
      </BlockComplete.Provider>
    )
  },
  function propsAreEqual(prevProps, nextProps) {
    return (
      prevProps.content === nextProps.content &&
      prevProps.streaming === nextProps.streaming
    )
  }
)

MemoizedMarkdownBlock.displayName = "MemoizedMarkdownBlock"

/**
 * Finds a safe blank-line split point outside open code fences, display math
 * blocks, lists, and tables so completed prefix blocks can be cached during
 * streaming instead of re-lexing the entire response on every token.
 */
function findSafeMarkdownSplit(markdown: string): number {
  if (markdown.length < 600) return 0
  const safeSplits: number[] = []
  let fence: string | undefined
  let inMath = false
  let offset = 0
  const lines = markdown.split("\n")

  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i]
    const nextOffset = offset + line.length + 1
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)
    if (fence) {
      if (marker && marker[1].startsWith(fence) && !line.slice(marker[0].length).trim()) {
        fence = undefined
      }
    } else if (marker) {
      fence = marker[1]
    } else {
      const mathMatches = line.match(/\$\$/g)
      if (mathMatches && mathMatches.length % 2 === 1) {
        inMath = !inMath
      }
      if (!inMath && line.trim() === "" && i > 0) {
        const prev = lines[i - 1].trimStart()
        const next = lines[i + 1].trimStart()
        const inListOrTable =
          /^(?:[-*+]|\d{1,9}[.)]|\|)/.test(prev) ||
          /^(?:[-*+]|\d{1,9}[.)]|\|)/.test(next)
        if (!inListOrTable) {
          safeSplits.push(nextOffset)
        }
      }
    }
    offset = nextOffset
  }

  // Keep at least the last two paragraphs in the active tail so setext
  // headings, loose UI blocks, and streaming stabilization have full context.
  return safeSplits.length >= 2 ? safeSplits[safeSplits.length - 2] : 0
}

function MarkdownComponent({
  children,
  id,
  className,
  components = INITIAL_COMPONENTS,
  sources,
  streaming,
}: MarkdownProps) {
  const generatedId = useId()
  const blockId = id ?? generatedId
  const prefixCacheRef = useRef<{
    prefix: string
    sources: MarkdownProps["sources"]
    blocks: ReturnType<typeof parseMarkdownIntoBlocks>
  } | null>(null)

  const blocks = useMemo(() => {
    if (!streaming) {
      prefixCacheRef.current = null
      return parseMarkdownIntoBlocks(prepareMarkdown(children, sources, false))
    }

    const splitAt = findSafeMarkdownSplit(children)
    if (splitAt <= 0) {
      return parseMarkdownIntoBlocks(prepareMarkdown(children, sources, true))
    }

    const prefix = children.slice(0, splitAt)
    const tail = children.slice(splitAt)
    let prefixBlocks =
      prefixCacheRef.current &&
      prefixCacheRef.current.prefix === prefix &&
      prefixCacheRef.current.sources === sources
        ? prefixCacheRef.current.blocks
        : null

    if (!prefixBlocks) {
      prefixBlocks = parseMarkdownIntoBlocks(prepareMarkdown(prefix, sources, false))
      prefixCacheRef.current = { prefix, sources, blocks: prefixBlocks }
    }

    const tailBlocks = parseMarkdownIntoBlocks(prepareMarkdown(tail, sources, true))
    return [...prefixBlocks, ...tailBlocks]
  }, [children, sources, streaming])

  return (
    <div className={className}>
      {blocks.map((block, index) => (
        <MemoizedMarkdownBlock
          // Position, not character offset: citations are linked and the
          // streaming tail is stabilised as the reply grows, so an offset
          // shifts under earlier blocks and remounts them mid-stream, which
          // reads as a flicker. Position keeps each block's DOM in place.
          key={`${blockId}-block-${index}`}
          content={block.content}
          components={components}
          streaming={streaming && index === blocks.length - 1}
        />
      ))}
    </div>
  )
}

const Markdown = memo(MarkdownComponent)
Markdown.displayName = "Markdown"

export { Markdown }
