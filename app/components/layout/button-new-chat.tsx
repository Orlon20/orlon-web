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
import { useChatLanguage } from "@/lib/user-preference-store/device-values"
import { Pencil } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { headerIconAction } from "./header-icon-action"

export function ButtonNewChat() {
  const router = useRouter()
  const signedIn = useOrlonAccount().account.state === "signedIn"
  const { copy, language } = useChatLanguage()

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
          className={headerIconAction}
          prefetch
          lang={language}
          aria-label={copy.newChat}
        >
          <Pencil aria-hidden="true" className="size-5" strokeWidth={1.8} />
        </Link>
      </TooltipTrigger>
      <TooltipContent lang={language}>
        {copy.newChat} {shortcutLabel(["mod", "shift", "U"])}
      </TooltipContent>
    </Tooltip>
  )
}
