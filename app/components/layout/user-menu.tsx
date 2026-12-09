"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { GUEST_OWNER, switchLocalOwner } from "@/lib/chat-store/account-vault"
import { useChats } from "@/lib/chat-store/chats/provider"
import { useMessages } from "@/lib/chat-store/messages/provider"
import { clearGuestChatId } from "@/lib/chat-store/new-chat"
import { APP_DOMAIN } from "@/lib/config"
import { PRIVACY_URL, TERMS_URL } from "@/lib/orlon/terms"
import { useUser } from "@/lib/user-store/provider"
import {
  CaretUpDownIcon,
  GearSixIcon,
  Globe,
  SignOutIcon,
} from "@phosphor-icons/react"
import { FileText, ShieldCheck } from "lucide-react"
import { useState } from "react"
import { FeedbackTrigger } from "./feedback/feedback-trigger"
import { SettingsDialog } from "./settings/settings-trigger"

type UserMenuProps = {
  /** "header": avatar button. "sidebar": full-width account row. */
  variant?: "header" | "sidebar"
  /** Sidebar hosts pass a handler that renders Settings outside the sheet. */
  onOpenSettings?: () => void
}

function initials(name?: string | null, email?: string | null) {
  const source = name?.trim() || email?.split("@")[0] || ""
  const parts = source.split(/\s+/).filter(Boolean)
  const letters =
    parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : source[0]
  return (letters || "").toUpperCase()
}

export function UserMenu({
  variant = "header",
  onOpenSettings,
}: UserMenuProps) {
  const { user, signOut } = useUser()
  const { resetChats } = useChats()
  const { resetMessages } = useMessages()
  const [isMenuOpen, setMenuOpen] = useState(false)
  const [isSettingsOpen, setSettingsOpen] = useState(false)

  if (!user || user.anonymous) return null

  const name = user.display_name?.trim() || user.email
  const fallback = initials(user.display_name, user.email)

  // The chat provider vaults local history by account; never erase it here.
  const handleSignOut = async () => {
    try {
      await switchLocalOwner(GUEST_OWNER)
      clearGuestChatId()
      await Promise.allSettled([resetMessages(), resetChats()])
      await signOut()
      // A full load drops every provider and cached reply for this account.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- sign-out navigation
      window.location.assign("/")
    } catch (error) {
      console.error("Sign out failed:", error)
      toast({ title: "Couldn't sign out. Try again.", status: "error" })
    }
  }

  return (
    <>
      <DropdownMenu open={isMenuOpen} onOpenChange={setMenuOpen} modal={false}>
        {variant === "sidebar" ? (
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="hover:bg-accent active:bg-selected focus-visible:bg-accent data-[state=open]:bg-accent flex h-12 w-full items-center gap-3 rounded-lg px-2 text-left transition-colors outline-none"
              aria-label={`Account menu for ${name}`}
            >
              <Avatar className="size-8">
                <AvatarImage src={user.profile_image || undefined} alt="" />
                <AvatarFallback className="bg-accent text-foreground text-xs font-medium">
                  {fallback}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="text-foreground block truncate text-sm leading-5">
                  {name}
                </span>
                {/* Plan label lands here once Orlon account data is connected. */}
                {user.display_name && (
                  <span className="text-muted-foreground block truncate text-xs leading-4">
                    {user.email}
                  </span>
                )}
              </span>
              <CaretUpDownIcon
                className="text-muted-icon size-4 shrink-0"
                aria-hidden="true"
              />
            </button>
          </DropdownMenuTrigger>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger
                aria-label="Account menu"
                className="focus-visible:ring-ring grid size-11 place-items-center rounded-full outline-none focus-visible:ring-[3px] md:size-8"
              >
                <Avatar className="bg-background hover:bg-muted">
                  <AvatarImage src={user.profile_image || undefined} alt="" />
                  <AvatarFallback className="text-xs font-medium">
                    {fallback}
                  </AvatarFallback>
                </Avatar>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>Account</TooltipContent>
          </Tooltip>
        )}
        <DropdownMenuContent
          className={
            variant === "sidebar"
              ? "w-(--radix-dropdown-menu-trigger-width) min-w-56"
              : "w-56"
          }
          align={variant === "header" ? "end" : "start"}
          side={variant === "header" ? "bottom" : "top"}
          sideOffset={6}
          collisionPadding={8}
          forceMount
          onCloseAutoFocus={(e) => {
            if (isSettingsOpen) return
            e.preventDefault()
            document
              .querySelector<HTMLElement>('[data-slot="dropdown-menu-trigger"][aria-haspopup="menu"]')
              ?.focus()
          }}
          onInteractOutside={(e) => {
            if (isSettingsOpen) {
              e.preventDefault()
              return
            }
            setMenuOpen(false)
          }}
        >
          <DropdownMenuLabel className="flex min-w-0 flex-col gap-0.5 font-normal">
            <span className="truncate text-sm font-medium">{name}</span>
            {user.display_name && (
              <span className="text-muted-foreground truncate text-xs">
                {user.email}
              </span>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() =>
              onOpenSettings ? onOpenSettings() : setSettingsOpen(true)
            }
            data-icon-motion="gear-ph"
          >
            <GearSixIcon className="size-4" />
            <span>Settings</span>
          </DropdownMenuItem>
          <FeedbackTrigger />
          <DropdownMenuItem asChild>
            <a
              href={APP_DOMAIN}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2"
            >
              <Globe className="size-4" />
              <span>orlon.org</span>
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={TERMS_URL} target="_blank" rel="noopener noreferrer">
              <FileText className="size-4" />
              <span>Terms</span>
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">
              <ShieldCheck className="size-4" />
              <span>Privacy Policy</span>
            </a>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={handleSignOut}>
            <SignOutIcon className="size-4" />
            <span>Sign out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {!onOpenSettings && (
        // Mounted outside the menu: the menu's content stays mounted (forceMount),
        // and a surface nested inside it would close with the menu.
        <SettingsDialog open={isSettingsOpen} onOpenChange={setSettingsOpen} />
      )}
    </>
  )
}
