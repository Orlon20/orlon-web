"use client"

import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import React, {
  createContext,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react"

type PromptInputContextType = {
  isLoading: boolean
  value: string
  setValue: (value: string) => void
  maxHeight: number | string
  onSubmit?: () => void
  /** Enter alone sends. When off, Ctrl/Cmd+Enter sends instead. */
  submitOnEnter: boolean
  disabled?: boolean
  textareaRef: React.RefObject<HTMLTextAreaElement | null>
}

const PromptInputContext = createContext<PromptInputContextType>({
  isLoading: false,
  value: "",
  setValue: () => {},
  maxHeight: 240,
  onSubmit: undefined,
  submitOnEnter: true,
  disabled: false,
  textareaRef: { current: null },
})

function usePromptInput() {
  const context = useContext(PromptInputContext)
  if (!context) {
    throw new Error("usePromptInput must be used within a PromptInput")
  }
  return context
}

type PromptInputProps = {
  isLoading?: boolean
  value?: string
  onValueChange?: (value: string) => void
  maxHeight?: number | string
  onSubmit?: () => void
  /** Enter alone sends. When off, Ctrl/Cmd+Enter sends instead. */
  submitOnEnter?: boolean
  children: React.ReactNode
  className?: string
}

function PromptInput({
  className,
  isLoading = false,
  maxHeight = 240,
  value,
  onValueChange,
  onSubmit,
  submitOnEnter = true,
  children,
}: PromptInputProps) {
  const [internalValue, setInternalValue] = useState(value || "")
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const handleChange = (newValue: string) => {
    setInternalValue(newValue)
    onValueChange?.(newValue)
  }

  return (
    <PromptInputContext.Provider
      value={{
        isLoading,
        value: value ?? internalValue,
        setValue: onValueChange ?? handleChange,
        maxHeight,
        onSubmit,
        submitOnEnter,
        textareaRef,
      }}
    >
      <div
        data-composer-surface=""
        className={cn(
          "border-input bg-background cursor-text rounded-3xl border p-2 shadow-xs",
          className
        )}
        onClick={(event) => {
          // The surface focuses the textarea when tapped, but a menu,
          // attachment or send control must keep its own focus behavior.
          const target = event.target as HTMLElement
          if (target.closest("button, a, input, textarea, [role='menu']"))
            return
          textareaRef.current?.focus({ preventScroll: true })
        }}
      >
        {children}
      </div>
    </PromptInputContext.Provider>
  )
}

/**
 * Phones and tablets raise the on-screen keyboard for any focus that is not a
 * deliberate tap, so only pointer-precise devices get focus without asking.
 */
export function canFocusUnprompted() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches
  )
}

export type PromptInputTextareaProps = {
  disableAutosize?: boolean
} & React.ComponentProps<typeof Textarea>

function PromptInputTextarea({
  className,
  onKeyDown,
  ref,
  disableAutosize = false,
  ...props
}: PromptInputTextareaProps) {
  const { value, setValue, maxHeight, onSubmit, submitOnEnter, disabled, textareaRef } =
    usePromptInput()
  useImperativeHandle(ref, () => textareaRef.current!, [textareaRef])

  useEffect(() => {
    const el = textareaRef.current
    if (disableAutosize || !el) return

    // Reset height to auto first to properly measure scrollHeight
    el.style.height = "auto"

    // Set the height based on content
    el.style.height = `${el.scrollHeight}px`
    el.style.overflowY = el.scrollHeight > el.clientHeight + 1 ? "auto" : "hidden"
  }, [value, className, disableAutosize, textareaRef])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(e)
    if (
      e.defaultPrevented ||
      e.nativeEvent.isComposing ||
      e.key !== "Enter" ||
      e.shiftKey ||
      e.altKey
    )
      return
    // With Enter-to-send off, a plain Enter adds a line; the send chord is
    // Ctrl/Cmd+Enter. This is how the rest of the app's composers behave.
    if (!submitOnEnter && !e.metaKey && !e.ctrlKey) return
    if (!onSubmit) return
    e.preventDefault()
    onSubmit()
  }

  const maxHeightStyle =
    typeof maxHeight === "number" ? `${maxHeight}px` : maxHeight

  return (
    <Textarea
      ref={textareaRef}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={handleKeyDown}
      className={cn(
        "text-primary min-h-[44px] w-full resize-none border-none bg-transparent shadow-none outline-none focus-visible:ring-0 focus-visible:ring-offset-0",
        "max-h-(--prompt-max-height) overflow-x-hidden overflow-y-hidden",
        className
      )}
      style={{ "--prompt-max-height": maxHeightStyle } as React.CSSProperties}
      rows={1}
      disabled={disabled}
      {...props}
    />
  )
}

type PromptInputActionsProps = React.HTMLAttributes<HTMLDivElement>

function PromptInputActions({
  children,
  className,
  ...props
}: PromptInputActionsProps) {
  return (
    <div className={cn("flex items-center gap-2", className)} {...props}>
      {children}
    </div>
  )
}

type PromptInputActionProps = {
  className?: string
  tooltip: React.ReactNode
  children: React.ReactNode
  side?: "top" | "bottom" | "left" | "right"
} & React.ComponentProps<typeof Tooltip>

function PromptInputAction({
  tooltip,
  children,
  className,
  side = "top",
  ...props
}: PromptInputActionProps) {
  const { disabled } = usePromptInput()

  return (
    <Tooltip {...props}>
      <TooltipTrigger
        asChild
        disabled={disabled}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side={side} className={className}>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  )
}

export {
  PromptInput,
  PromptInputTextarea,
  PromptInputActions,
  PromptInputAction,
}
