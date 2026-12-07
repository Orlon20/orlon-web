"use client"

import { toast } from "@/components/ui/toast"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { importLegacyProjects } from "./legacy-import"
import {
  cleanProjectInstructions,
  cleanProjectName,
  sortProjects,
  type LocalProject,
} from "./model"
import { readProjects, writeProjects } from "./store"

type ProjectsContext = {
  projects: LocalProject[]
  isLoading: boolean
  getProject: (id: string | null | undefined) => LocalProject | undefined
  /** Chats per project id. */
  chatCounts: Map<string, number>
  createProject: (
    name: string,
    instructions?: string
  ) => Promise<LocalProject | null>
  updateProject: (
    id: string,
    patch: { name?: string; instructions?: string }
  ) => Promise<void>
  /** Deletes the project; its chats are kept and move back to Chats. */
  deleteProject: (id: string) => Promise<void>
  /** Puts a chat in a project (or takes it out with null). */
  moveChat: (chatId: string, projectId: string | null) => Promise<void>
}

const Context = createContext<ProjectsContext | null>(null)

// Survives remounts of the page (and keeps background reads from blanking
// the list). The provider is above the routes, but this also covers any
// client boundary that remounts it.
let cachedProjects: LocalProject[] | null = null

export function useProjects() {
  const value = useContext(Context)
  if (!value)
    throw new Error("useProjects must be used within ProjectsProvider")
  return value
}

export function ProjectsProvider({ children }: { children: React.ReactNode }) {
  const {
    chats,
    setChatProject,
    releaseProject,
    isLoading: chatsLoading,
  } = useChats()
  const { account } = useOrlonAccount()
  const signedInName =
    account.state === "signedIn" ? account.user.username : null
  const [projects, setProjects] = useState<LocalProject[]>(
    () => cachedProjects ?? []
  )
  const [isLoading, setIsLoading] = useState(() => cachedProjects === null)
  // The latest list, so back-to-back changes never write a stale copy.
  const latest = useRef<LocalProject[]>(cachedProjects ?? [])

  // Projects live in the same account-scoped store as chats. Wait for the
  // owner switch to finish so another account's projects never flash up.
  useEffect(() => {
    if (chatsLoading) return
    let alive = true
    if (cachedProjects) {
      latest.current = cachedProjects
      setProjects(cachedProjects)
      setIsLoading(false)
    }
    const load = async () => {
      const owner =
        account.state === "signedIn"
          ? account.user.username
          : account.state === "signedOut"
            ? null
            : undefined
      if (owner !== undefined) {
        await importLegacyProjects(owner).catch(() => 0)
      }
      const list = await readProjects()
      if (!alive) return
      cachedProjects = list
      latest.current = list
      setProjects(list)
    }
    void load().finally(() => alive && setIsLoading(false))
    return () => {
      alive = false
    }
  }, [chatsLoading, account.state, signedInName])

  // An account switch clears the live store; forget the old list at once.
  useEffect(() => {
    const reset = () => {
      cachedProjects = null
      latest.current = []
      setProjects([])
      setIsLoading(true)
    }
    window.addEventListener("orlon:chats-reset", reset)
    return () => window.removeEventListener("orlon:chats-reset", reset)
  }, [])

  const commit = useCallback(async (next: LocalProject[]) => {
    const sorted = sortProjects(next)
    const previous = latest.current
    latest.current = sorted
    cachedProjects = sorted
    setProjects(sorted)
    try {
      await writeProjects(sorted)
    } catch {
      latest.current = previous
      cachedProjects = previous
      setProjects(previous)
      toast({ title: "Couldn't save that change", status: "error" })
      throw new Error("save failed")
    }
  }, [])

  const touch = useCallback(
    (id: string) =>
      latest.current.map((p) =>
        p.id === id ? { ...p, updated_at: new Date().toISOString() } : p
      ),
    []
  )

  const createProject = useCallback(
    async (rawName: string, rawInstructions = "") => {
      const name = cleanProjectName(rawName)
      if (!name) return null
      const now = new Date().toISOString()
      const project: LocalProject = {
        id: crypto.randomUUID(),
        name,
        instructions: cleanProjectInstructions(rawInstructions),
        created_at: now,
        updated_at: now,
      }
      try {
        await commit([project, ...latest.current])
        return project
      } catch {
        return null
      }
    },
    [commit]
  )

  const updateProject = useCallback(
    async (id: string, patch: { name?: string; instructions?: string }) => {
      const name =
        patch.name === undefined ? undefined : cleanProjectName(patch.name)
      if (name === "") return
      await commit(
        latest.current.map((p) =>
          p.id === id
            ? {
                ...p,
                ...(name !== undefined && { name }),
                ...(patch.instructions !== undefined && {
                  instructions: cleanProjectInstructions(patch.instructions),
                }),
                updated_at: new Date().toISOString(),
              }
            : p
        )
      )
    },
    [commit]
  )

  const deleteProject = useCallback(
    async (id: string) => {
      await releaseProject(id)
      await commit(latest.current.filter((p) => p.id !== id))
    },
    [commit, releaseProject]
  )

  const moveChat = useCallback(
    async (chatId: string, projectId: string | null) => {
      await setChatProject(chatId, projectId)
      if (projectId) await commit(touch(projectId)).catch(() => {})
    },
    [setChatProject, commit, touch]
  )

  const chatCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const c of chats)
      if (c.project_id)
        counts.set(c.project_id, (counts.get(c.project_id) ?? 0) + 1)
    return counts
  }, [chats])

  const getProject = useCallback(
    (id: string | null | undefined) =>
      id ? projects.find((p) => p.id === id) : undefined,
    [projects]
  )

  const value = useMemo(
    () => ({
      projects,
      isLoading,
      getProject,
      chatCounts,
      createProject,
      updateProject,
      deleteProject,
      moveChat,
    }),
    [
      projects,
      isLoading,
      getProject,
      chatCounts,
      createProject,
      updateProject,
      deleteProject,
      moveChat,
    ]
  )

  return <Context.Provider value={value}>{children}</Context.Provider>
}
