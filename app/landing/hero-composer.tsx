"use client"

import {
  COMPOSER_SEND_BUTTON,
  COMPOSER_SURFACE,
  COMPOSER_TEXTAREA,
} from "@/app/components/chat-input/composer-styles"
import { cn } from "@/lib/utils"
import { ArrowUp } from "@phosphor-icons/react"
import { useRef, useState } from "react"

// Short starting points; picking one fills the box rather than sending.
const EXAMPLES = ["Compare DeepSeek and GPT", "Plan a week of dinners", "Explain JWTs like I'm new"] as const

/**
 * The chat's own composer on the download page. Sending opens Orlon Chat with the text already in its composer
 * (`/?prompt=`), so a visitor can start from here without installing anything. A plain GET form, so it works before
 * scripts load too.
 */
export function HeroComposer() {
  const [value, setValue] = useState("")
  const form = useRef<HTMLFormElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const ready = value.trim().length > 0

  return (
    <div className="mt-8 w-full max-w-[560px] text-left">
      <form
        ref={form}
        action="/"
        method="get"
        className={cn(COMPOSER_SURFACE, "flex items-end gap-2 pt-0 pr-2 pb-2")}
        onSubmit={(event) => {
          if (!ready) event.preventDefault()
        }}
      >
        <label htmlFor="landing-prompt" className="sr-only">
          Ask Orlon Chat
        </label>
        <textarea
          ref={field}
          id="landing-prompt"
          name="prompt"
          rows={1}
          value={value}
          placeholder="Ask anything"
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            if (ready) form.current?.requestSubmit()
          }}
          className={cn(
            COMPOSER_TEXTAREA,
            "max-h-40 flex-1 resize-none bg-transparent pt-3.5 pb-1.5 outline-none field-sizing-content"
          )}
        />
        <button
          type="submit"
          aria-label="Ask in Orlon Chat"
          data-ready={ready}
          disabled={!ready}
          className={cn(COMPOSER_SEND_BUTTON, "grid place-items-center")}
        >
          <ArrowUp aria-hidden weight="bold" className="size-4" />
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => {
              setValue(example)
              field.current?.focus()
            }}
            className="ease-standard min-h-8 rounded-full border border-border bg-transparent px-3 text-[13px] text-muted-foreground transition-colors duration-150 outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
          >
            {example}
          </button>
        ))}
      </div>
    </div>
  )
}
