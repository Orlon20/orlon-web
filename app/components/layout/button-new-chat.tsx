"use client"

import { useKeyShortcut } from "@/app/hooks/use-key-shortcut"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { triggerNewChat } from "@/lib/chat-store/new-chat"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { shortcutLabel } from "@/lib/shortcuts"
import { SquarePen } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"

export function ButtonNewChat() {
  const router = useRouter()
  const signedIn = useOrlonAccount().account.state === "signedIn"

  useKeyShortcut(
    (e) =>
      (e.key === "u" || e.key === "U") &&
      (e.metaKey || e.ctrlKey) &&
      e.shiftKey,
    () => {
      if (triggerNewChat({ signedIn })) router.push("/")
    }
  )

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href="/"
          onNavigate={(event) => {
            if (!triggerNewChat({ signedIn })) event.preventDefault()
          }}
          className="text-foreground/85 hover:bg-accent active:bg-selected focus-visible:ring-ring grid size-11 place-items-center rounded-[10px] transition-colors outline-none focus-visible:ring-[3px]"
          prefetch
          aria-label="New chat"
        >
          <SquarePen className="size-5" strokeWidth={1.8} />
        </Link>
      </TooltipTrigger>
      <TooltipContent>
        New chat {shortcutLabel(["mod", "shift", "U"])}
      </TooltipContent>
    </Tooltip>
  )
}
