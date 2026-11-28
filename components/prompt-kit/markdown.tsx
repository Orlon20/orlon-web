"use client"

import { LinkMarkdown } from "@/app/components/chat/link-markdown"
import { CitationChip } from "@/app/components/chat/search-activity"
import { MessageSource, prepareMarkdown } from "@/lib/message-format"
import { cn } from "@/lib/utils"
import { marked } from "marked"
import { ComponentProps, memo, useId, useMemo } from "react"
import ReactMarkdown, { Components } from "react-markdown"
import rehypeKatex from "rehype-katex"
import remarkBreaks from "remark-breaks"
import remarkGfm from "remark-gfm"
import remarkMath from "remark-math"
import "katex/dist/katex.min.css"
import { OrlonUiBlock } from "@/app/components/orlon-ui/orlon-ui-block"
import { isUiBlock } from "@/lib/orlon-ui/schema"
import { createContext, useContext } from "react"
import { CodeBlockView, codeText } from "../prompt-kit/code-block"

const BlockComplete = createContext(true)
function OrlonUiFromContext({ source }: { source: string }) {
  return <OrlonUiBlock source={source} complete={useContext(BlockComplete)} />
}

export type MarkdownProps = {
  children: string
  id?: string
  className?: string
  components?: Partial<Components>
  sources?: MessageSource[]
  streaming?: boolean
}

const remarkPlugins = [remarkGfm, remarkBreaks, remarkMath]
// Malformed TeX shows as its source text instead of throwing and blanking the whole message.
const rehypePlugins: NonNullable<
  ComponentProps<typeof ReactMarkdown>["rehypePlugins"]
> = [[rehypeKatex, { throwOnError: false, strict: "ignore" }]]

function parseMarkdownIntoBlocks(markdown: string): string[] {
  const tokens = marked.lexer(markdown)
  return tokens.map((token) => token.raw)
}

const INITIAL_COMPONENTS: Partial<Components> = {
  code: function CodeComponent({ className, children, ...props }) {
    const isInline =
      !props.node?.position?.start.line ||
      props.node?.position?.start.line === props.node?.position?.end.line

    if (isInline) {
      return (
        <span
          className={cn(
            "bg-primary-foreground rounded-sm px-1 font-mono text-sm",
            className
          )}
          {...props}
        >
          {children}
        </span>
      )
    }

    const language = className?.match(/language-([\w+#-]+)/)?.[1]
    // Intelligent UI: validated, native components instead of raw JSON,
    // also when the model fenced the spec as plain json.
    if (isUiBlock(language, codeText(children))) {
      return <OrlonUiFromContext source={codeText(children)} />
    }
    // Streaming-safe: the block mounts once its fence opens and grows in
    // place; code text is always a string, whatever markdown hands over.
    return <CodeBlockView code={codeText(children)} language={language} />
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
  pre: function PreComponent({ children }) {
    return <>{children}</>
  },
  // Tables read as part of the answer: no outer card, just a header rule and
  // row separators. They scroll inside their own width on a narrow phone.
  // `node` is react-markdown's syntax tree, not a DOM attribute.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  table: function TableComponent({ children, node, ...props }) {
    return (
      <div className="orlon-table not-prose my-4 overflow-x-auto overscroll-x-contain">
        <table
          {...props}
          style={{ display: "table" }}
          className="[&_thead]:border-border/60 [&_thead]:text-muted-foreground [&_tr+tr]:border-border/40 w-full border-collapse text-left text-[13.5px] leading-5 [&_td]:px-2 [&_td]:py-2 [&_td]:align-top [&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th]:px-2 [&_th]:py-2 [&_th]:align-bottom [&_th]:text-xs [&_th]:font-medium [&_th]:whitespace-nowrap [&_th:first-child]:pl-0 [&_th:last-child]:pr-0 [&_thead]:border-b [&_tr+tr]:border-t"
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
    const complete =
      !streaming ||
      !/^ {0,3}(`{3,}|~{3,})/m.test(content) ||
      (content.match(/^ {0,3}(`{3,}|~{3,})/gm) || []).length % 2 === 0
    return (
      <BlockComplete.Provider value={complete}>
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={rehypePlugins}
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
  const blocks = useMemo(
    () =>
      parseMarkdownIntoBlocks(prepareMarkdown(children, sources, streaming)),
    [children, sources, streaming]
  )

  return (
    <div className={className}>
      {blocks.map((block, index) => (
        <MemoizedMarkdownBlock
          key={`${blockId}-block-${index}`}
          content={block}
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
