import { COMPOSER_CONTROL } from "@/app/components/chat-input/control-styles"
import { Button } from "@/components/ui/button"
import { Popover, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { dismissKeyboard } from "@/lib/viewport"
import { GlobeIcon } from "@phosphor-icons/react"
import React from "react"
import { PopoverContentAuth } from "./popover-content-auth"

type ButtonSearchProps = {
  isSelected?: boolean
  onToggle?: (isSelected: boolean) => void
  isAuthenticated: boolean
}

export function ButtonSearch({
  isSelected = false,
  onToggle,
  isAuthenticated,
}: ButtonSearchProps) {
  const handleClick = () => {
    const newState = !isSelected
    onToggle?.(newState)
  }

  if (!isAuthenticated) {
    return (
      <Popover onOpenChange={(open) => open && dismissKeyboard()}>
        <PopoverTrigger asChild>
          <Button
            variant="secondary"
            className={cn(COMPOSER_CONTROL, "size-9 p-0 max-md:size-11 pointer-coarse:size-11")}
            aria-label="Search"
          >
            <GlobeIcon className="size-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContentAuth />
      </Popover>
    )
  }

  return (
    <Button
      variant="secondary"
      className={cn(
        COMPOSER_CONTROL,
        "max-md:h-11 pointer-coarse:h-11 has-[>svg]:px-2.5 md:has-[>svg]:px-3",
        isSelected &&
          "bg-info/10 text-info hover:bg-info/15 hover:text-info dark:bg-info/12 dark:hover:bg-info/18"
      )}
      onClick={handleClick}
      aria-label="Search the web"
      aria-pressed={isSelected}
    >
      <GlobeIcon className="size-4" />
      <span className="hidden md:block">Search</span>
    </Button>
  )
}
