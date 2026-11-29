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
          onClick={() => triggerNewChat({ signedIn })}
          className="text-foreground/90 hover:text-foreground hover:bg-muted active:bg-muted/70 bg-card border-input focus-visible:ring-ring inline-flex size-10 items-center justify-center rounded-full border p-0 shadow-xs transition-[color,background-color,transform] outline-none focus-visible:ring-[3px] active:scale-[0.96]"
          prefetch
          aria-label="New Chat"
        >
          <SquarePen className="size-5" strokeWidth={2} />
        </Link>
      </TooltipTrigger>
      <TooltipContent>
        New chat {shortcutLabel(["mod", "shift", "U"])}
      </TooltipContent>
    </Tooltip>
  )
}
