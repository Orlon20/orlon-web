"use client"

import type { LocalProject } from "@/lib/projects/model"
import { PROJECTS_STORAGE_KEY, readProjects } from "@/lib/projects/store"
import type { Message } from "ai"
import { getCachedChats } from "./chats/api"
import { getCachedMessages } from "./messages/api"
import {
  clearChatStores,
  deleteFromIndexedDBStrict,
  readFromIndexedDBStrict,
  writeToIndexedDBStrict,
} from "./persist"
import type { Chats } from "./types"

export const GUEST_OWNER = "guest"

type StoredMessages = { id: string; messages: Message[] }

export type ChatVault = {
  id: string
  version: 1
  at: number
  chats: Chats[]
  messages: StoredMessages[]
  projects: LocalProject[]
}

const ACTIVE_OWNER = "active-owner"

/** Stable key for one account's local data; guest data never mixes with it. */
export function ownerKey(username?: string | null) {
  const name = username?.trim().toLowerCase()
  return name ? `user:${name}` : GUEST_OWNER
}

function mergedChats(left: Chats[], right: Chats[]) {
  const byId = new Map<string, Chats>()
  for (const chat of [...left, ...right]) {
    const previous = byId.get(chat.id)
    if (
      !previous ||
      Date.parse(chat.updated_at || "") >= Date.parse(previous.updated_at || "")
    ) {
      byId.set(chat.id, chat)
    }
  }
  return [...byId.values()]
}

function mergedProjects(left: LocalProject[], right: LocalProject[]) {
  const byId = new Map<string, LocalProject>()
  for (const project of [...left, ...right]) {
    const previous = byId.get(project.id)
    if (
      !previous ||
      Date.parse(project.updated_at) >= Date.parse(previous.updated_at)
    ) {
      byId.set(project.id, project)
    }
  }
  return [...byId.values()]
}

function mergedMessages(left: Message[], right: Message[]) {
  const byId = new Map<string, Message>()
  for (const message of [...left, ...right]) {
    const previous = byId.get(message.id)
    if (!previous || message.content.length >= previous.content.length) {
      byId.set(message.id, message)
    }
  }
  return [...byId.values()].sort(
    (a, b) => +new Date(a.createdAt || 0) - +new Date(b.createdAt || 0)
  )
}

async function activeSnapshot() {
  const [chats, projects] = await Promise.all([
    getCachedChats(true),
    readProjects(true),
  ])
  if (chats.length === 0) return { chats: [], messages: [], projects }
  const messages = await Promise.all(
    chats.map(async (chat) => ({
      id: chat.id,
      messages: await getCachedMessages(chat.id, true),
    }))
  )
  return { chats, messages, projects }
}

async function readVault(owner: string): Promise<ChatVault | null> {
  const value = await readFromIndexedDBStrict<ChatVault>("vault", owner)
  if (!value || Array.isArray(value) || value.version !== 1) return null
  return value
}

async function writeVault(owner: string, vault: ChatVault) {
  await writeToIndexedDBStrict("vault", { ...vault, id: owner })
}

/** A backup is only useful if it can be read back. */
async function verifyVault(
  owner: string,
  chats: number,
  messages: number,
  projects: number
) {
  const saved = await readVault(owner)
  if (!saved) return false
  return (
    saved.chats.length >= chats &&
    saved.messages.reduce((total, item) => total + item.messages.length, 0) >=
      messages &&
    saved.projects.length >= projects
  )
}

/**
 * Keep the live copy for this account on the device when it is hidden. The
 * live stores are cleared only after the vault write has been read back.
 */
export async function archiveActiveChats(owner: string) {
  const live = await activeSnapshot()
  if (live.chats.length === 0 && live.projects.length === 0) {
    await clearChatStores()
    await deleteFromIndexedDBStrict("sync", PROJECTS_STORAGE_KEY)
    return { chats: 0, messages: 0 }
  }

  const previous = await readVault(owner)
  const byChat = new Map(
    (previous?.messages || []).map((item) => [item.id, item.messages])
  )
  for (const item of live.messages) {
    const current = byChat.get(item.id) || []
    byChat.set(item.id, mergedMessages(current, item.messages))
  }

  const vault: ChatVault = {
    id: owner,
    version: 1,
    at: Date.now(),
    chats: mergedChats(previous?.chats || [], live.chats),
    messages: [...byChat.entries()].map(([id, messages]) => ({ id, messages })),
    projects: mergedProjects(previous?.projects || [], live.projects),
  }
  await writeVault(owner, vault)
  if (
    !(await verifyVault(
      owner,
      vault.chats.length,
      vault.messages.reduce((n, item) => n + item.messages.length, 0),
      vault.projects.length
    ))
  ) {
    throw new Error("The local chat backup could not be verified.")
  }
  await clearChatStores()
  await deleteFromIndexedDBStrict("sync", PROJECTS_STORAGE_KEY)
  return {
    chats: live.chats.length,
    messages: live.messages.reduce((n, item) => n + item.messages.length, 0),
  }
}

/** Put an account's backed-up chats back into the live stores. */
export async function restoreVault(owner: string) {
  const vault = await readVault(owner)
  if (!vault) return 0
  for (const chat of vault.chats) {
    await writeToIndexedDBStrict("chats", chat)
  }
  for (const item of vault.messages) {
    await writeToIndexedDBStrict("messages", item)
  }
  if (vault.projects.length > 0) {
    await writeToIndexedDBStrict("sync", {
      id: PROJECTS_STORAGE_KEY,
      items: vault.projects,
    })
  }
  await deleteFromIndexedDBStrict("vault", owner)
  return vault.chats.length
}

export async function activeOwner() {
  const value = await readFromIndexedDBStrict<{ id: string; owner: string }>(
    "sync",
    ACTIVE_OWNER
  )
  return value && !Array.isArray(value) ? value.owner : null
}

export async function rememberActiveOwner(owner: string) {
  await writeToIndexedDBStrict("sync", { id: ACTIVE_OWNER, owner })
}

/**
 * Existing installs have no owner marker. Their live history belongs to the
 * person who is using the app now, so adopt it instead of guessing "guest".
 */
export async function ensureLocalOwner(owner: string) {
  const current = await activeOwner()
  if (current) return current
  await rememberActiveOwner(owner)
  return owner
}

/**
 * Move the live store from one account to another without deleting either
 * side. A first run adopts any existing history for the current account.
 */
export async function switchLocalOwner(next: string) {
  const current = await activeOwner()
  if (current === next) {
    // A crash can leave the owner marker pointing at an empty live store
    // with its backup still on disk.
    const live = await activeSnapshot()
    if (live.chats.length === 0) await restoreVault(next)
    return { switched: false, restored: false }
  }

  if (current) await archiveActiveChats(current)

  // Mark the destination first: if restore is interrupted, the next load
  // sees the right owner and restores the vault instead of moving data again.
  await rememberActiveOwner(next)
  const restored = await restoreVault(next)
  return { switched: true, restored: restored > 0 }
}
