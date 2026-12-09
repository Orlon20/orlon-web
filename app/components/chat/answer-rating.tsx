"use client"

import { toast } from "@/components/ui/toast"
import { fetchClient } from "@/lib/fetch"
import { cn } from "@/lib/utils"
import { ThumbsDown, ThumbsUp } from "lucide-react"
import { useCallback, useState } from "react"

/** The kind of question, guessed from the answer itself.
 *
 *  The API counts ratings per task as well as per model, and the reply is the
 *  only thing the message knows. A code fence means coding, a formula means
 *  reasoning; everything else is general. This is a label on a rating, never a
 *  routing decision, so a wrong guess costs nothing.
 */
export function taskKindOf(
  turn: { model?: string } | null,
  text: string
): "general" | "coding" | "reasoning" | "writing" | "vision" {
  if (/```(?:[a-z]+)?\n[\s\S]*?```/i.test(text)) return "coding"
  if (/\$\$[\s\S]+?\$\$|\\frac|\\sum|\\int/.test(text)) return "reasoning"
  return "general"
}

type Rating = "up" | "down"

/**
 * A thumb on one answer.
 *
 * It sits in the response action row, beside copy and read-aloud, because that
 * is where a person already reaches to judge a reply. Pressing the same thumb
 * again clears the rating; pressing the other one switches it.
 *
 * Nothing about the conversation is sent — only the model, up or down, and the
 * kind of question. The API counts that per model, which is what makes the
 * rating useful without reading anyone's chats.
 */
export function AnswerRating({
  model,
  task,
  className,
}: {
  /** The model that produced the answer, from the turn annotation. */
  model?: string | null
  task?: "general" | "coding" | "reasoning" | "writing" | "vision"
  className?: string
}) {
  const [rating, setRating] = useState<Rating | null>(null)
  const [sending, setSending] = useState(false)

  const send = useCallback(
    async (next: Rating | null) => {
      if (!model) return
      const previous = rating
      setRating(next)
      if (!next) return

      setSending(true)
      try {
        const reply = await fetchClient("/api/orlon/feedback", {
          method: "POST",
          body: JSON.stringify({
            rating: next,
            model,
            ...(task ? { task } : {}),
          }),
        })
        if (!reply.ok) throw new Error("rating failed")
        if (previous !== next) {
          toast({
            title: next === "up" ? "Glad that helped." : "Thanks, noted.",
            status: "success",
          })
        }
      } catch {
        // A rating is a courtesy, never a task. Put the button back rather than
        // showing an error over an answer that was fine.
        setRating(previous)
      } finally {
        setSending(false)
      }
    },
    [model, rating, task]
  )

  // Without a model there is nothing to attribute a rating to, so the control
  // does not appear rather than appearing and doing nothing.
  if (!model) return null

  const thumb = (value: Rating) => {
    const on = rating === value
    const Icon = value === "up" ? ThumbsUp : ThumbsDown
    return (
      <button
        type="button"
        aria-label={value === "up" ? "Good answer" : "Bad answer"}
        aria-pressed={on}
        disabled={sending}
        onClick={() => void send(on ? null : value)}
        className={cn(
          "ease-standard text-muted-icon hover:text-foreground hover:bg-accent active:bg-selected focus-visible:ring-ring flex size-8 items-center justify-center rounded-lg bg-transparent outline-none transition-[color,background-color,scale] duration-(--duration-hover) focus-visible:ring-[3px] active:scale-[0.96] disabled:pointer-events-none pointer-coarse:size-11 max-sm:size-11",
          on && value === "up" && "text-success hover:text-success",
          on && value === "down" && "text-destructive hover:text-destructive"
        )}
      >
        <Icon
          className="size-4"
          strokeWidth={1.8}
          {...(on ? { fill: "currentColor" } : {})}
        />
      </button>
    )
  }

  return (
    <span
      role="group"
      aria-label="Rate this answer"
      className={cn("flex items-center gap-0.5", className)}
    >
      {thumb("up")}
      {thumb("down")}
    </span>
  )
}
