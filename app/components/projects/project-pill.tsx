"use client"

import { useChats } from "@/lib/chat-store/chats/provider"
import { useChatSession } from "@/lib/chat-store/session/provider"
import { useProjects } from "@/lib/projects/provider"
import { FolderOpen, X } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"

const PILL =
  "text-foreground/85 pointer-events-auto flex h-11 max-w-full items-center gap-1.5 rounded-[10px] text-sm font-medium md:h-9 pointer-coarse:min-h-11"

/**
 * Where this chat lives, in the header's centre: "New chat in X" while
 * starting one from a project (with a way out), the project's name inside
 * one of its chats (back to the project). Nothing outside projects.
 */
export function ProjectPill({ className }: { className?: string }) {
  const pathname = usePathname()
  const params = useSearchParams()
  const { chatId } = useChatSession()
  const { getChatById } = useChats()
  const { getProject } = useProjects()

  const starting =
    pathname === "/" ? getProject(params.get("project")) : undefined
  const inChat = chatId
    ? getProject(getChatById(chatId)?.project_id)
    : undefined
  const project = starting ?? inChat

  return (
    <AnimatePresence initial={false}>
      {project && (
        <motion.div
          key={project.id}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2 }}
          className={`min-w-0 ${className ?? ""}`}
        >
          {starting ? (
            <div className={`${PILL} pl-2`}>
              <FolderOpen
                className="text-muted-foreground size-3.5 shrink-0"
                strokeWidth={1.8}
              />
              <span className="truncate">
                <span className="text-muted-foreground max-sm:hidden">
                  New chat in{" "}
                </span>
                {project.name}
              </span>
              <Link
                href="/"
                aria-label="Start a chat outside this project"
                className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring grid size-11 shrink-0 place-items-center rounded-[10px] transition-colors outline-none focus-visible:ring-[3px] md:size-8 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
              >
                <X className="size-3.5" strokeWidth={2} />
              </Link>
            </div>
          ) : (
            <Link
              href={`/p/${project.id}`}
              title={project.name}
              className={`${PILL} hover:text-foreground hover:bg-accent focus-visible:ring-ring px-2 transition-colors outline-none focus-visible:ring-[3px] md:px-3`}
            >
              <FolderOpen
                className="text-muted-foreground size-3.5 shrink-0"
                strokeWidth={1.8}
              />
              <span className="truncate">{project.name}</span>
            </Link>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
