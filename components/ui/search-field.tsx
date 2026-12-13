"use client"

import { cn } from "@/lib/utils"
import { Search, X } from "lucide-react"
import { useRef } from "react"

export function SearchField({
  label,
  value,
  onChange,
  className,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  const input = useRef<HTMLInputElement>(null)

  return (
    <div className={cn("relative", className)}>
      <Search aria-hidden className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 my-auto size-4" strokeWidth={1.8} />
      <input
        ref={input}
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value && !event.nativeEvent.isComposing) {
            event.preventDefault()
            onChange("")
          }
        }}
        className="bg-card border-border placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/35 h-10 w-full rounded-xl border pr-12 pl-10 text-base outline-none focus-visible:ring-[3px] pointer-coarse:h-11 md:text-sm pointer-coarse:text-base [&::-webkit-search-cancel-button]:appearance-none"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            input.current?.focus()
            onChange("")
          }}
          className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring absolute inset-y-0 right-1 my-auto grid size-8 place-items-center rounded-lg outline-none focus-visible:ring-2 pointer-coarse:right-0 pointer-coarse:size-11"
        >
          <X aria-hidden className="size-4" strokeWidth={1.8} />
        </button>
      )}
    </div>
  )
}
