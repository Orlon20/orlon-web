"use client"

import { PenIcon } from "@/app/components/layout/sidebar/nav-icons"
import { NAV_ICON, NEW_CHAT_ACCENT, RAIL_BUTTON } from "@/app/components/layout/sidebar/nav-styles"
import { useKeyShortcut } from "@/app/hooks/use-key-shortcut"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { triggerNewChat } from "@/lib/chat-store/new-chat"
import { useOrlonAccount } from "@/lib/orlon/account-provider"
import { shortcutLabel } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"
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
          className={cn(RAIL_BUTTON, NEW_CHAT_ACCENT, "h-11 w-11")}
          prefetch
          aria-label="New chat"
        >
          <PenIcon {...NAV_ICON} />
        </Link>
      </TooltipTrigger>
      <TooltipContent>
        New chat {shortcutLabel(["mod", "shift", "U"])}
      </TooltipContent>
    </Tooltip>
  )
}
