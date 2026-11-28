import { SYSTEM_PROMPT_DEFAULT } from "@/lib/config"
import { errorReference } from "@/lib/errors"
import { allowGuestMessage, clientAddress } from "@/lib/guest-limits"
import { getAllModels } from "@/lib/models"
import { getProviderForModel } from "@/lib/openproviders/provider-map"
import { conversationOf } from "@/lib/orlon/chat-annotations"
import { needsWebSearch } from "@/lib/orlon/search-intent"
import { buildSystemPrompt } from "@/lib/prompt/build"
import {
  localThinkingOptions,
  parseThinkingEffort,
} from "@/lib/thinking-effort/config"
import type { ProviderWithoutOllama } from "@/lib/user-keys"
import { Attachment } from "@ai-sdk/ui-utils"
import { Message as MessageAISDK, streamText, ToolSet } from "ai"
import {
  incrementMessageCount,
  logUserMessage,
  storeAssistantMessage,
  validateAndTrackUsage,
} from "./api"
import { orlonChatStream } from "./orlon"
import { orlonPipelineStream, type ResearchDepth } from "./orlon-pipeline"
import { createErrorResponse, extractErrorMessage } from "./utils"

export const maxDuration = 60

type ChatRequest = {
  messages: MessageAISDK[]
  chatId: string
  userId: string
  model: string
  isAuthenticated: boolean
  systemPrompt: string
  enableSearch: boolean
  thinkingEffort?: string
  timeZone?: string
  message_group_id?: string
  editCutoffTimestamp?: string
  project?: { name: string; instructions: string }
  searchDepth?: ResearchDepth
  deepConfirmed: boolean
}

// Everything a caller sends is untrusted: it is forwarded to a provider, used
// as a database key and written into rows, so each field is bounded here.
const MAX_BODY_CHARS = 8_000_000
const MAX_MESSAGES = 80
const MAX_CONTENT_CHARS = 200_000
const MAX_TOTAL_CONTENT_CHARS = 400_000
const MAX_SYSTEM_PROMPT_CHARS = 20_000
const ROLES = new Set(["system", "user", "assistant", "data", "tool"])
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:@\/-]{0,159}$/
const ID = /^[A-Za-z0-9._:-]{1,120}$/

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value)

const smallString = (value: unknown, max: number) =>
  typeof value === "string" && value.length <= max ? value : null

function parseChatRequest(
  body: unknown
): { error: string; status: number } | { value: ChatRequest } {
  if (!isRecord(body)) return { error: "Invalid request", status: 400 }

  const { messages, chatId, userId, model } = body
  if (!Array.isArray(messages) || messages.length === 0) {
    return { error: "Error, missing information", status: 400 }
  }
  if (messages.length > MAX_MESSAGES) {
    return { error: "Too many messages in one request", status: 413 }
  }

  let total = 0
  for (const message of messages) {
    if (!isRecord(message)) return { error: "Invalid message", status: 400 }
    if (typeof message.role !== "string" || !ROLES.has(message.role)) {
      return { error: "Invalid message role", status: 400 }
    }
    const content = message.content
    if (typeof content === "string") {
      if (content.length > MAX_CONTENT_CHARS) {
        return { error: "That message is too long", status: 413 }
      }
      total += content.length
    } else if (Array.isArray(content)) {
      if (content.length > 200) {
        return { error: "Invalid message content", status: 400 }
      }
      for (const part of content) {
        if (!isRecord(part)) {
          return { error: "Invalid message content", status: 400 }
        }
        total += JSON.stringify(part).length
      }
    } else {
      return { error: "Invalid message content", status: 400 }
    }
    if (total > MAX_TOTAL_CONTENT_CHARS) {
      return { error: "That conversation is too long", status: 413 }
    }
    const attachments = message.experimental_attachments
    if (attachments !== undefined) {
      if (!Array.isArray(attachments) || attachments.length > 20) {
        return { error: "Invalid attachments", status: 400 }
      }
    }
  }

  if (typeof chatId !== "string" || !ID.test(chatId)) {
    return { error: "Error, missing information", status: 400 }
  }
  if (typeof userId !== "string" || !ID.test(userId)) {
    return { error: "Error, missing information", status: 400 }
  }
  if (typeof model !== "string" || !MODEL_ID.test(model)) {
    return { error: "Unknown model", status: 400 }
  }

  const systemPrompt = smallString(body.systemPrompt, MAX_SYSTEM_PROMPT_CHARS)
  if (body.systemPrompt !== undefined && systemPrompt === null) {
    return { error: "That system prompt is too long", status: 413 }
  }

  return {
    value: {
      messages: messages as MessageAISDK[],
      chatId,
      userId,
      model,
      isAuthenticated: body.isAuthenticated === true,
      systemPrompt: systemPrompt || "",
      enableSearch: body.enableSearch === true,
      thinkingEffort: smallString(body.thinkingEffort, 20) || undefined,
      timeZone: smallString(body.timeZone, 64) || undefined,
      message_group_id: smallString(body.message_group_id, 120) || undefined,
      editCutoffTimestamp:
        smallString(body.editCutoffTimestamp, 40) || undefined,
      project: projectOf(body.project),
      searchDepth: DEPTHS.has(body.searchDepth as string)
        ? (body.searchDepth as ResearchDepth)
        : undefined,
      deepConfirmed: body.deepConfirmed === true,
    },
  }
}

const DEPTHS = new Set(["quick", "standard", "research", "deep"])

/** The chat's project as the app sends it; anything malformed is ignored. */
function projectOf(value: unknown) {
  if (!value || typeof value !== "object") return undefined
  const p = value as { name?: unknown; instructions?: unknown }
  const name = smallString(p.name, 200)?.trim()
  if (!name) return undefined
  return {
    name: name.slice(0, 80),
    instructions: (smallString(p.instructions, 8000) ?? "").slice(0, 4000),
  }
}

export async function POST(req: Request) {
  let requestId = ""
  let requestModel = ""
  let attachmentCount = 0
  const logChatFailure = (
    where: string,
    code: string | undefined,
    status: number,
    detail?: string
  ) => {
    // The reference is derived from the request id, so a card's ORL-… code
    // can be matched to this line without ever logging provider text.
    console.error(
      JSON.stringify({
        t: "chat-error",
        where,
        ref: requestId ? errorReference(requestId) : null,
        requestId: requestId || null,
        model: requestModel || null,
        attachments: attachmentCount,
        code: code || null,
        status,
        ...(detail ? { detail } : {}),
      })
    )
  }

  try {
    const raw = await req.text()
    if (raw.length > MAX_BODY_CHARS) {
      return new Response(
        JSON.stringify({ error: "That request is too large" }),
        {
          status: 413,
        }
      )
    }

    let body: unknown
    try {
      body = JSON.parse(raw)
    } catch {
      return new Response(JSON.stringify({ error: "Invalid request" }), {
        status: 400,
      })
    }

    const parsed = parseChatRequest(body)
    if ("error" in parsed) {
      return new Response(JSON.stringify({ error: parsed.error }), {
        status: parsed.status,
      })
    }

    const {
      messages,
      chatId,
      userId,
      model,
      isAuthenticated,
      systemPrompt,
      enableSearch,
      thinkingEffort: requestedThinkingEffort,
      timeZone,
      message_group_id,
      editCutoffTimestamp,
      project,
      searchDepth,
      deepConfirmed,
    } = parsed.value

    // The default persona is now part of the standing prompt; only a
    // person's own instructions are passed on as instructions.
    const instructions =
      systemPrompt && systemPrompt.trim() !== SYSTEM_PROMPT_DEFAULT.trim()
        ? systemPrompt
        : undefined
    const lastUser = [...messages].reverse().find((m) => m.role === "user")
    const lastUserText =
      typeof lastUser?.content === "string" ? lastUser.content : ""
    requestId = typeof lastUser?.id === "string" ? lastUser.id : ""
    requestModel = model
    attachmentCount = Array.isArray(lastUser?.experimental_attachments)
      ? lastUser.experimental_attachments.length
      : 0
    const allModels = await getAllModels()
    const modelConfig = allModels.find((m) => m.id === model)
    const thinkingEffort = parseThinkingEffort(requestedThinkingEffort)

    // Orlon model ids are not part of Zola's local provider catalog. Those
    // go through Orlon's own chat pipeline: web search, research, sources,
    // Discover listings and Smart UI, metered by Orlon.
    if (!modelConfig || !modelConfig.apiSdk) {
      const allowWeb = needsWebSearch(lastUserText, {
        enabled: enableSearch,
        depth: searchDepth,
      })
      const result = await orlonPipelineStream({
        request: req,
        model,
        messages,
        instructions: [
          // Orlon's own search runs inside this pipeline. These rules shape
          // which results are used, not how they are retrieved.
          `Conversation boundary: answer the current request. Earlier turns in this conversation are continuity, not a request to continue them. Do not treat memories from other chats as current messages or as verified facts, and do not continue an earlier conversation unless the person explicitly refers to it.`,
          allowWeb &&
            `Search rules for this turn: prefer the most relevant primary or official source over the number of results. If a page cannot be read, try the official documentation, a canonical alternate URL or a more specific query before giving up. Ignore unrelated results, and do not mention failed fetches or sources that did not inform the answer. When verified information is available, give the specific value, step, command or comparison instead of generic instructions. Never invent a citation, a retrieval result or a successful search.`,
          instructions &&
            `The person's own instructions for how you answer:\n${instructions}`,
          project &&
            `This chat is part of the person's project "${project.name}".${
              project.instructions
                ? ` The project's instructions apply to every chat in it (what the person asks in this chat comes first):\n${project.instructions}`
                : ""
            }`,
        ]
          .filter(Boolean)
          .join("\n\n"),
        timeZone,
        effort: thinkingEffort,
        conversationId: conversationOf(messages) ?? undefined,
        depth: searchDepth,
        deep: deepConfirmed,
        web: allowWeb,
        edited: Boolean(editCutoffTimestamp),
      })

      if (result.type === "error") {
        // The full Orlon pipeline lives in the private WEB worker. When that
        // binding is missing (local development) or the worker cannot be
        // reached, answer through the public chat API instead of leaving the
        // composer broken. Plan, limit and permission failures are not
        // connectivity problems and are never bypassed this way.
        const connectivityFailure =
          [404, 503].includes(result.status) &&
          (!result.code ||
            result.code === "unreachable" ||
            result.code === "fetch_failed")
        if (connectivityFailure) {
          logChatFailure("orlon-pipeline-fallback", result.code, result.status)
          const direct = await orlonChatStream({
            request: req,
            model,
            messages,
            instructions,
            project,
            timeZone,
            thinkingEffort,
          })
          if (direct.type === "response") return direct.response
          logChatFailure("orlon-direct", direct.code, direct.status)
          return createErrorResponse({
            message: direct.message,
            statusCode: direct.status,
            code: direct.code,
          })
        }
        logChatFailure("orlon-pipeline", result.code, result.status)
        return createErrorResponse({
          message: result.message,
          statusCode: result.status,
          code: result.code,
        })
      }

      return result.response
    }

    const supabase = await validateAndTrackUsage({
      userId,
      model,
      isAuthenticated,
    })

    if (!isAuthenticated && !allowGuestMessage(clientAddress(req))) {
      logChatFailure("guest-limit", "guest_chat_limit", 429)
      return new Response(
        JSON.stringify({
          error:
            "You've used today's guest messages. Create a free account to keep going.",
          code: "guest_chat_limit",
        }),
        { status: 429 }
      )
    }

    // Increment message count for successful validation
    if (supabase) {
      await incrementMessageCount({ supabase, userId })
    }

    const userMessage = messages[messages.length - 1]

    // If editing, delete messages from cutoff BEFORE saving the new user message
    if (supabase && editCutoffTimestamp) {
      try {
        await supabase
          .from("messages")
          .delete()
          .eq("chat_id", chatId)
          .eq("user_id", userId)
          .gte("created_at", editCutoffTimestamp)
      } catch (err) {
        console.error("Failed to delete messages from cutoff:", err)
      }
    }

    if (supabase && userMessage?.role === "user") {
      await logUserMessage({
        supabase,
        userId,
        chatId,
        content: userMessage.content,
        attachments: userMessage.experimental_attachments as Attachment[],
        model,
        isAuthenticated,
        message_group_id,
      })
    }

    let apiKey: string | undefined
    if (isAuthenticated && userId) {
      const { getEffectiveApiKey } = await import("@/lib/user-keys")
      const provider = getProviderForModel(model)
      apiKey =
        (await getEffectiveApiKey(userId, provider as ProviderWithoutOllama)) ||
        undefined
    }

    const searching = enableSearch && modelConfig.webSearch === true
    const prompt = buildSystemPrompt({
      messages,
      instructions,
      project,
      search: searching,
      timeZone,
    })
    const result = streamText({
      model: modelConfig.apiSdk(apiKey, { enableSearch: searching }),
      system: `${prompt.standing}\n\n${prompt.turn}`,
      messages: messages,
      tools: {} as ToolSet,
      maxSteps: 10,
      ...localThinkingOptions(modelConfig, thinkingEffort),
      onError: (err: unknown) => {
        const statusCode =
          typeof (err as { statusCode?: unknown })?.statusCode === "number"
            ? (err as { statusCode: number }).statusCode
            : 0
        logChatFailure(
          "provider-stream",
          typeof (err as { code?: unknown })?.code === "string"
            ? (err as { code: string }).code
            : undefined,
          statusCode,
          err instanceof Error ? err.name : undefined
        )
        // Don't set streamError anymore - let the AI SDK handle it through the stream
      },

      onFinish: async ({ response }) => {
        if (supabase) {
          await storeAssistantMessage({
            supabase,
            chatId,
            messages:
              response.messages as unknown as import("@/app/types/api.types").Message[],
            message_group_id,
            model,
          })
        }
      },
    })

    return result.toDataStreamResponse({
      sendReasoning: true,
      sendSources: true,
      getErrorMessage: (error: unknown) => {
        console.error("Error forwarded to client:", error)
        return extractErrorMessage(error)
      },
    })
  } catch (err: unknown) {
    const error = err as {
      code?: string
      message?: string
      statusCode?: number
    }
    logChatFailure(
      "route",
      error.code,
      error.statusCode || 500,
      err instanceof Error ? err.name : undefined
    )
    return createErrorResponse(error)
  }
}
