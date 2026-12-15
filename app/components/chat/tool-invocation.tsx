"use client"

import { Button } from "@/components/ui/button"
import { openConnectWindow } from "@/lib/integrations/use-integrations"
import { cn } from "@/lib/utils"
import type { ToolInvocationUIPart } from "@ai-sdk/ui-utils"
import {
  CaretDown,
  CheckCircle,
  Code,
  Link,
  Nut,
  Wrench,
} from "@phosphor-icons/react"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowUpRight } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useMemo, useState } from "react"

export type ConnectPromptLink = {
  toolkit: string
  url: string
}

function titleCaseWord(word: string): string {
  if (!word) return ""
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

function formatSlugPhrase(slug: string): string {
  const parts = slug.split("_").filter(Boolean)
  if (parts.length === 0) return slug
  if (parts.length === 1) return titleCaseWord(parts[0])
  const app = titleCaseWord(parts[0])
  const action = parts.slice(1).map((w, i) => (i === 0 ? titleCaseWord(w) : w.toLowerCase())).join(" ")
  return `${app} · ${action}`
}

export function formatToolDisplayName(
  toolName: string,
  args?: Record<string, unknown>
): string {
  if (toolName === "COMPOSIO_SEARCH_TOOLS") return "Apps · Find tools"
  if (toolName === "COMPOSIO_GET_TOOL_SCHEMAS") return "Apps · Inspect tool"
  if (toolName === "COMPOSIO_MANAGE_CONNECTIONS") return "Apps · Connect account"
  if (toolName === "COMPOSIO_MULTI_EXECUTE_TOOL") {
    const tools = Array.isArray(args?.tools) ? args.tools : []
    if (tools.length === 1) {
      const first = tools[0] as Record<string, unknown> | undefined
      const slug = typeof first?.tool_slug === "string" ? first.tool_slug : ""
      if (slug) return formatSlugPhrase(slug)
    }
    if (tools.length > 1) return `Apps · Run ${tools.length} actions`
    return "Apps · Run action"
  }
  if (/^[A-Z0-9]+_[A-Z0-9_]+$/.test(toolName)) {
    return formatSlugPhrase(toolName)
  }
  return toolName
}

export function parseToolResult(result: unknown): {
  parsedResult: unknown
  parseError: string | null
} {
  if (!result) return { parsedResult: null, parseError: null }
  try {
    if (Array.isArray(result)) return { parsedResult: result, parseError: null }

    if (
      typeof result === "object" &&
      result !== null &&
      "content" in result &&
      Array.isArray((result as { content?: unknown }).content)
    ) {
      const contentList = (result as { content: { type?: string; text?: string }[] }).content
      const textContent = contentList.find((item) => item?.type === "text")
      if (!textContent?.text) return { parsedResult: null, parseError: null }

      try {
        return { parsedResult: JSON.parse(textContent.text), parseError: null }
      } catch {
        return { parsedResult: textContent.text, parseError: null }
      }
    }

    return { parsedResult: result, parseError: null }
  } catch {
    return { parsedResult: null, parseError: "Failed to parse result" }
  }
}

export function extractConnectLinks(
  value: unknown,
  hintToolkit = "",
  depth = 0,
  seen = new Set<string>(),
  out: ConnectPromptLink[] = []
): ConnectPromptLink[] {
  if (!value || depth > 5 || typeof value !== "object") return out
  if (Array.isArray(value)) {
    for (const item of value) {
      extractConnectLinks(item, hintToolkit, depth + 1, seen, out)
    }
    return out
  }

  const obj = value as Record<string, unknown>
  const ownToolkit =
    (typeof obj.toolkit === "string" && obj.toolkit) ||
    (typeof obj.app === "string" && obj.app) ||
    (typeof obj.slug === "string" && obj.slug) ||
    hintToolkit

  const candidateUrl =
    (typeof obj.redirect_url === "string" && obj.redirect_url) ||
    (typeof obj.redirectUrl === "string" && obj.redirectUrl) ||
    (typeof obj.connect_url === "string" && obj.connect_url) ||
    (typeof obj.connectUrl === "string" && obj.connectUrl) ||
    ""

  if (candidateUrl) {
    try {
      const parsed = new URL(candidateUrl)
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        !seen.has(parsed.href)
      ) {
        seen.add(parsed.href)
        out.push({
          toolkit: ownToolkit ? titleCaseWord(ownToolkit) : "App",
          url: parsed.href,
        })
      }
    } catch {}
  }

  for (const [key, child] of Object.entries(obj)) {
    if (child && typeof child === "object") {
      const nextHint =
        key === "data" || key === "results" || key === "toolkit_connection_statuses"
          ? ownToolkit
          : key
      extractConnectLinks(child, nextHint, depth + 1, seen, out)
    }
  }
  return out
}

export function toolInvocationHasConnectLink(part: ToolInvocationUIPart): boolean {
  if (part.toolInvocation.state !== "result") return false
  const { parsedResult } = parseToolResult(part.toolInvocation.result)
  return extractConnectLinks(parsedResult).length > 0
}

interface ToolInvocationProps {
  toolInvocations: ToolInvocationUIPart[]
  className?: string
  defaultOpen?: boolean
}

const TRANSITION = {
  type: "spring",
  duration: 0.2,
  bounce: 0,
}

export function ToolInvocation({
  toolInvocations,
  defaultOpen = false,
}: ToolInvocationProps) {
  const [isExpanded, setIsExpanded] = useState(defaultOpen)

  const toolInvocationsData = Array.isArray(toolInvocations)
    ? toolInvocations
    : [toolInvocations]

  // Group tool invocations by toolCallId
  const groupedTools = toolInvocationsData.reduce(
    (acc, item) => {
      const { toolCallId } = item.toolInvocation
      if (!acc[toolCallId]) {
        acc[toolCallId] = []
      }
      acc[toolCallId].push(item)
      return acc
    },
    {} as Record<string, ToolInvocationUIPart[]>
  )

  const uniqueToolIds = Object.keys(groupedTools)
  const isSingleTool = uniqueToolIds.length === 1

  if (isSingleTool) {
    return (
      <SingleToolView
        toolInvocations={toolInvocationsData}
        defaultOpen={defaultOpen}
        className="mb-3"
      />
    )
  }

  return (
    <div className="mb-3">
      <div className="border-border/50 bg-muted/30 flex flex-col gap-0 rounded-2xl border px-3.5 py-1.5">
        <button
          onClick={(e) => {
            e.preventDefault()
            setIsExpanded(!isExpanded)
          }}
          type="button"
          className="text-muted-foreground hover:text-foreground flex w-full flex-row items-center px-0.5 py-1.5 transition-colors pointer-coarse:min-h-11"
        >
          <div className="flex flex-1 flex-row items-center gap-2 text-left text-sm">
            <Nut className="text-muted-foreground size-4" />
            <span className="font-medium text-foreground/90">App actions</span>
            <div className="bg-secondary text-secondary-foreground rounded-full px-1.5 py-0.5 font-mono text-[11px]">
              {uniqueToolIds.length}
            </div>
          </div>
          <CaretDown
            className={cn(
              "h-4 w-4 transition-transform",
              isExpanded ? "rotate-180 transform" : ""
            )}
          />
        </button>

        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={TRANSITION}
              className="overflow-hidden"
            >
              <div className="border-border/50 border-t px-0 pt-3 pb-3">
                <div className="space-y-2">
                  {uniqueToolIds.map((toolId) => {
                    const toolInvocationsForId = groupedTools[toolId]

                    if (!toolInvocationsForId?.length) return null

                    return (
                      <div
                        key={toolId}
                        className="pb-2 last:border-0 last:pb-0"
                      >
                        <SingleToolView
                          toolInvocations={toolInvocationsForId}
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

type SingleToolViewProps = {
  toolInvocations: ToolInvocationUIPart[]
  defaultOpen?: boolean
  className?: string
}

function SingleToolView({
  toolInvocations,
  defaultOpen = false,
  className,
}: SingleToolViewProps) {
  // Group by toolCallId and pick the most informative state
  const groupedTools = toolInvocations.reduce(
    (acc, item) => {
      const { toolCallId } = item.toolInvocation
      if (!acc[toolCallId]) {
        acc[toolCallId] = []
      }
      acc[toolCallId].push(item)
      return acc
    },
    {} as Record<string, ToolInvocationUIPart[]>
  )

  // For each toolCallId, get the most informative state (result > call > requested)
  const toolsToDisplay = Object.values(groupedTools)
    .map((group) => {
      const resultTool = group.find(
        (item) => item.toolInvocation.state === "result"
      )
      const callTool = group.find(
        (item) => item.toolInvocation.state === "call"
      )
      const partialCallTool = group.find(
        (item) => item.toolInvocation.state === "partial-call"
      )

      // Return the most informative one
      return resultTool || callTool || partialCallTool
    })
    .filter(Boolean) as ToolInvocationUIPart[]

  if (toolsToDisplay.length === 0) return null

  // If there's only one tool, display it directly
  if (toolsToDisplay.length === 1) {
    return (
      <SingleToolCard
        toolData={toolsToDisplay[0]}
        defaultOpen={defaultOpen}
        className={className}
      />
    )
  }

  // If there are multiple tools, show them in a list
  return (
    <div className={className}>
      <div className="space-y-4">
        {toolsToDisplay.map((tool) => (
          <SingleToolCard
            key={tool.toolInvocation.toolCallId}
            toolData={tool}
            defaultOpen={defaultOpen}
          />
        ))}
      </div>
    </div>
  )
}

// New component to handle individual tool cards
function SingleToolCard({
  toolData,
  defaultOpen = false,
  className,
}: {
  toolData: ToolInvocationUIPart
  defaultOpen?: boolean
  className?: string
}) {
  const queryClient = useQueryClient()
  const [isExpanded, setIsExpanded] = useState(defaultOpen)
  const { toolInvocation } = toolData
  const { state, toolName, toolCallId, args } = toolInvocation
  const isLoading = state === "call" || state === "partial-call"
  const isCompleted = state === "result"
  const result = isCompleted ? toolInvocation.result : undefined
  const displayName = useMemo(
    () => formatToolDisplayName(toolName, args as Record<string, unknown> | undefined),
    [toolName, args]
  )

  // Parse the result JSON if available
  const { parsedResult, parseError } = useMemo(() => {
    if (!isCompleted || !result) return { parsedResult: null, parseError: null }
    return parseToolResult(result)
  }, [isCompleted, result])

  const connectLinks = useMemo(
    () => (isCompleted ? extractConnectLinks(parsedResult) : []),
    [isCompleted, parsedResult]
  )

  // Format the arguments for display
  const formattedArgs = args
    ? Object.entries(args).map(([key, value]) => (
        <div key={key} className="mb-1">
          <span className="text-muted-foreground font-medium">{key}:</span>{" "}
          <span className="font-mono">
            {typeof value === "object"
              ? value === null
                ? "null"
                : Array.isArray(value)
                  ? value.length === 0
                    ? "[]"
                    : JSON.stringify(value)
                  : JSON.stringify(value)
              : String(value)}
          </span>
        </div>
      ))
    : null

  // Render generic results based on their structure
  const renderResults = () => {
    if (!parsedResult) return "No result data available"

    // Handle array of items with url, title, and snippet (like search results)
    if (Array.isArray(parsedResult) && parsedResult.length > 0) {
      // Check if items look like search results
      if (
        parsedResult[0] &&
        typeof parsedResult[0] === "object" &&
        "url" in parsedResult[0] &&
        "title" in parsedResult[0]
      ) {
        return (
          <div className="space-y-3">
            {parsedResult.map(
              (
                item: { url: string; title: string; snippet?: string },
                index: number
              ) => {
                const safeHref = /^https?:\/\//i.test(String(item.url ?? "").trim())
                  ? String(item.url).trim()
                  : null
                return (
                <div
                  key={index}
                  className="border-border/50 border-b pb-3 last:border-0 last:pb-0"
                >
                  {safeHref ? (
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary group flex min-w-0 items-center gap-1 font-medium hover:underline"
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">{item.title}</span>
                      <Link className="h-3 w-3 shrink-0 opacity-70 transition-opacity group-hover:opacity-100" />
                    </a>
                  ) : (
                    <div className="min-w-0 font-medium [overflow-wrap:anywhere]">{item.title}</div>
                  )}
                  <div className="text-muted-foreground mt-1 font-mono text-xs break-all [overflow-wrap:anywhere]">
                    {item.url}
                  </div>
                  {item.snippet && (
                    <div className="mt-1 line-clamp-2 text-sm">
                      {item.snippet}
                    </div>
                  )}
                </div>
                )
              }
            )}
          </div>
        )
      }

      // Generic array display
      return (
        <div className="font-mono text-xs">
          <pre className="whitespace-pre-wrap [overflow-wrap:anywhere]">
            {JSON.stringify(parsedResult, null, 2)}
          </pre>
        </div>
      )
    }

    // Handle object results
    if (typeof parsedResult === "object" && parsedResult !== null) {
      const resultObj = parsedResult as Record<string, unknown>
      const title = typeof resultObj.title === "string" ? resultObj.title : null
      const rawHtmlUrl =
        typeof resultObj.html_url === "string" ? resultObj.html_url.trim() : null
      const htmlUrl = rawHtmlUrl && /^https?:\/\//i.test(rawHtmlUrl) ? rawHtmlUrl : null

      return (
        <div>
          {title && <div className="mb-2 font-medium">{title}</div>}
          {htmlUrl && (
            <div className="mb-2">
              <a
                href={htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary flex min-w-0 items-center gap-1 hover:underline"
              >
                <span className="font-mono min-w-0 break-all [overflow-wrap:anywhere]">{htmlUrl}</span>
                <Link className="h-3 w-3 shrink-0 opacity-70" />
              </a>
            </div>
          )}
          <div className="font-mono text-xs">
            <pre className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {JSON.stringify(parsedResult, null, 2)}
            </pre>
          </div>
        </div>
      )
    }

    // Handle string results
    if (typeof parsedResult === "string") {
      return (
        <div className="whitespace-pre-wrap break-all [overflow-wrap:anywhere]">
          {parsedResult}
        </div>
      )
    }

    // Fallback
    return "No result data available"
  }

  return (
    <div
      className={cn(
        "border-border/50 bg-muted/30 flex min-w-0 flex-col gap-0 rounded-2xl border px-3 py-1",
        className
      )}
    >
      <button
        onClick={(e) => {
          e.preventDefault()
          setIsExpanded(!isExpanded)
        }}
        type="button"
        className="text-muted-foreground hover:text-foreground flex w-full flex-row items-center px-0.5 py-1.5 transition-colors pointer-coarse:min-h-11"
      >
        <div className="flex min-w-0 flex-1 flex-row items-center gap-2 text-left text-sm">
          <Wrench className="text-muted-foreground size-4 shrink-0" />
          <span className="truncate font-medium text-foreground/90">{displayName}</span>
          <AnimatePresence mode="popLayout" initial={false}>
            {isLoading ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.9, filter: "blur(2px)" }}
                animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, scale: 0.9, filter: "blur(2px)" }}
                transition={{ duration: 0.15 }}
                key="loading"
              >
                <div className="text-info inline-flex items-center text-xs">
                  <span className="shimmer-text">Running</span>
                </div>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.9, filter: "blur(2px)" }}
                animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, scale: 0.9, filter: "blur(2px)" }}
                transition={{ duration: 0.15 }}
                key="completed"
              >
                <div className="border-success/25 bg-success/10 text-success inline-flex items-center rounded-full border px-1.5 py-0.5 text-[11px]">
                  <CheckCircle className="mr-1 h-3 w-3" />
                  Done
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <CaretDown
          className={cn(
            "h-4 w-4 shrink-0 transition-transform",
            isExpanded ? "rotate-180 transform" : ""
          )}
        />
      </button>

      {connectLinks.length > 0 && (
        <div className="border-border/50 flex flex-wrap border-t items-center justify-between gap-2 px-0.5 py-2">
          <span className="text-muted-foreground text-xs">
            Authorize to continue with {connectLinks.map((c) => c.toolkit).join(", ")}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {connectLinks.map((item) => (
              <Button
                key={item.url}
                type="button"
                size="sm"
                className="min-h-7 gap-1 rounded-full px-3 text-xs pointer-coarse:min-h-11"
                onClick={() => {
                  openConnectWindow(item.url, () => {
                    void queryClient.invalidateQueries({
                      queryKey: ["orlon-integrations"],
                    })
                  })
                }}
              >
                Connect {item.toolkit}
                <ArrowUpRight className="size-3.5" />
              </Button>
            ))}
          </div>
        </div>
      )}

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={TRANSITION}
            className="overflow-hidden"
          >
            <div className="min-w-0 space-y-3 px-3 pt-3 pb-3">
              {/* Arguments section */}
              {args && Object.keys(args).length > 0 && (
                <div>
                  <div className="text-muted-foreground mb-1 text-xs font-medium">
                    Arguments
                  </div>
                  <div className="border-border/50 bg-muted/30 min-w-0 overflow-x-auto rounded-lg border p-2 text-sm break-all [overflow-wrap:anywhere]">
                    {formattedArgs}
                  </div>
                </div>
              )}

              {/* Result section */}
              {isCompleted && (
                <div>
                  <div className="text-muted-foreground mb-1 text-xs font-medium">
                    Result
                  </div>
                  <div className="border-border/50 bg-muted/30 max-h-60 min-w-0 overflow-auto rounded-lg border p-2 text-sm">
                    {parseError ? (
                      <div className="text-destructive">{parseError}</div>
                    ) : (
                      renderResults()
                    )}
                  </div>
                </div>
              )}

              {/* Tool call ID */}
              <div className="text-muted-foreground flex min-w-0 items-center justify-between text-xs">
                <div className="flex min-w-0 items-center">
                  <Code className="mr-1 inline size-3 shrink-0" />
                  Tool Call ID:{" "}
                  <span className="ml-1 min-w-0 truncate font-mono">{toolCallId}</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
