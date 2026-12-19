"use client"

import { getCachedChats, getChat } from "@/lib/chat-store/chats/api"
import { linkConversation } from "@/lib/chat-store/chats/links"
import { cacheMessages, getCachedMessages } from "@/lib/chat-store/messages/api"
import { writeToIndexedDBStrict } from "@/lib/chat-store/persist"
import type { Chats } from "@/lib/chat-store/types"
import { fetchClient } from "@/lib/fetch"
import { conversationOf } from "@/lib/orlon/chat-annotations"
import { PROJECTS_STORAGE_KEY, readProjects } from "@/lib/projects/store"
import { repairedReplies } from "@/lib/orlon/reply-repair"
import { API_ROUTE_CSRF } from "@/lib/routes"
import type { Message } from "ai"
import type {
  LegacyChat,
  LegacyChatMessage,
  LegacyProject,
} from "./legacy-chats"

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value)

const string = (value: unknown) => (typeof value === "string" ? value : "")

/** A stored time as epoch ms: ISO strings, epoch seconds or milliseconds. */
const timeOf = (value: unknown): number => {
  if (typeof value === "number" && Number.isFinite(value)) {
    if (value <= 0) return Number.NaN
    return new Date(value < 1e12 ? value * 1000 : value).getTime()
  }
  const text = string(value)
  // A numeric string is an epoch value, not a date: Date.parse("1765...")
  // is NaN and Date.parse("0") is the year 2000.
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const n = Number(text)
    if (!Number.isFinite(n) || n <= 0) return Number.NaN
    return timeOf(n)
  }
  return Date.parse(text)
}

function messageOf(value: unknown): LegacyChatMessage | null {
  if (!isObject(value)) return null
  const role = value.role
  const content = string(value.content).trim()
  const id = string(value.id)
  const createdAt = timeOf(value.createdAt)
  if (
    (role !== "user" && role !== "assistant") ||
    !content ||
    !id ||
    !Number.isFinite(createdAt)
  ) {
    return null
  }
  return {
    id,
    role,
    content,
    createdAt: new Date(createdAt).toISOString(),
    ...(Array.isArray(value.annotations)
      ? {
          annotations: value.annotations.filter(isObject) as Array<
            Record<string, unknown>
          >,
        }
      : {}),
  }
}

function chatOf(value: unknown): LegacyChat | null {
  if (!isObject(value)) return null
  const id = string(value.id)
  const title = string(value.title).trim()
  const model = string(value.model).trim() || "martllm:z-ai/glm-5.3-flash"
  const createdAt = timeOf(value.createdAt)
  const updatedAt = timeOf(value.updatedAt)
  if (
    !id ||
    !title ||
    !Number.isFinite(createdAt) ||
    !Number.isFinite(updatedAt)
  ) {
    return null
  }
  const messages = (Array.isArray(value.messages) ? value.messages : [])
    .map(messageOf)
    .filter(Boolean) as LegacyChatMessage[]
  if (!messages.length) return null
  const projectValue = isObject(value.project) ? value.project : null
  const project =
    projectValue &&
    string(projectValue.id).trim() &&
    string(projectValue.name).trim()
      ? {
          id: string(projectValue.id).trim(),
          name: string(projectValue.name).trim(),
          instructions: string(projectValue.instructions),
        }
      : null
  return {
    id,
    title,
    model,
    createdAt: new Date(createdAt).toISOString(),
    updatedAt: new Date(updatedAt).toISOString(),
    pinned: value.pinned === true,
    project,
    messages,
  }
}

export type LegacyImportResult = { chats: number; messages: number }

/**
 * Copy old conversations into this browser without touching anything the
 * new app already has. A chat that exists here, or whose messages were
 * already restored, is left exactly as it is.
 */
export async function importLegacyChats(
  values: unknown
): Promise<LegacyImportResult> {
  const incoming = (Array.isArray(values) ? values : [])
    .map(chatOf)
    .filter(Boolean) as LegacyChat[]
  if (incoming.length === 0) return { chats: 0, messages: 0 }

  const existing = new Map(
    (await getCachedChats()).map((chat) => [chat.id, chat])
  )
  // A conversation has one local chat even though the two ids differ.
  const conversationToChat = new Map<string, string>()
  for (const chat of existing.values()) {
    const conversationId = conversationOf(await getCachedMessages(chat.id))
    if (conversationId) conversationToChat.set(conversationId, chat.id)
  }

  let chats = 0
  let messages = 0
  const importedIds: string[] = []
  const repairedIds: string[] = []
  const projects = new Map<string, LegacyProject>()

  for (const source of incoming) {
    const linkedId = conversationToChat.get(source.id)
    const localId = existing.has(source.id) ? source.id : linkedId || source.id
    const here = existing.get(localId) || (await getChat(localId))
    if (here) {
      const cached = await getCachedMessages(here.id)
      if (cached.length > 0) {
        // Already here: only mend replies saved shorter than they finished.
        const mended = repairedReplies(cached, source.messages)
        if (mended) {
          await cacheMessages(here.id, mended)
          repairedIds.push(here.id)
        }
        continue
      }
    }

    if (source.project) projects.set(source.project.id, source.project)
    const chat: Chats = here ?? {
      id: localId,
      title: source.title,
      created_at: source.createdAt,
      updated_at: source.updatedAt,
      model: source.model,
      user_id: "guest",
      public: true,
      project_id: source.project?.id ?? null,
      pinned: source.pinned,
      pinned_at: source.pinned ? source.updatedAt : null,
    }

    const turns = source.messages.map(
      (message) =>
        ({
          id: message.id,
          role: message.role,
          content: message.content,
          createdAt: new Date(message.createdAt),
          ...(message.annotations
            ? { annotations: message.annotations as Message["annotations"] }
            : {}),
        }) as Message
    )

    if (!here) await writeToIndexedDBStrict("chats", chat)
    await cacheMessages(chat.id, turns)
    await linkConversation(chat.id, source.id)
    existing.set(chat.id, chat)
    conversationToChat.set(source.id, chat.id)
    importedIds.push(chat.id)
    chats += 1
    messages += turns.length
  }

  if (projects.size > 0) {
    const current = await readProjects()
    const byId = new Map(current.map((project) => [project.id, project]))
    for (const [id, project] of projects) {
      if (byId.has(id)) continue
      byId.set(id, {
        ...project,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
    }
    await writeToIndexedDBStrict("sync", {
      id: PROJECTS_STORAGE_KEY,
      items: [...byId.values()],
    })
  }

  const changedIds = [...importedIds, ...repairedIds]
  if (changedIds.length > 0 && typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("orlon:legacy-chats-imported", {
        detail: { ids: changedIds },
      })
    )
  }

  return { chats, messages }
}

/**
 * Ask the account API for old conversations and write them here. Bounded so
 * a slow account can never hold the app on a loading screen forever.
 */
export async function pullLegacyChats(): Promise<LegacyImportResult> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 30_000)
  try {
    const load = () =>
      fetchClient("/api/orlon/legacy-chats", {
        method: "POST",
        signal: controller.signal,
      })
    let response = await load()
    // The first page can finish hydrating before the CSRF cookie exists.
    if (response.status === 403) {
      await fetch(API_ROUTE_CSRF, { cache: "no-store" }).catch(() => null)
      response = await load()
    }
    if (!response.ok) throw new Error("Old chats couldn't be reached.")
    const body = await response.json().catch(() => null)
    return importLegacyChats(body?.chats)
  } finally {
    window.clearTimeout(timeout)
  }
}
