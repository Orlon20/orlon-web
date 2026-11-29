"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { discoverDraftHref, discoverPrompt, type DiscoverTask } from "@/lib/orlon/discover-assist"
import type { Opportunity } from "@/lib/orlon/discover"
import {
  ArrowUpRight,
  BookmarkCheck,
  BookmarkPlus,
  FileText,
  ListChecks,
  MessageSquareText,
  Scale,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"

export function DiscoverAssistant({
  items,
  watchlist,
}: {
  items: Opportunity[]
  watchlist?: { saved: boolean; pending: boolean; onSelect: () => void }
}) {
  const router = useRouter()
  const [question, setQuestion] = useState("")
  const [questionOpen, setQuestionOpen] = useState(false)
  const ask = (task: DiscoverTask, text?: string) =>
    router.push(discoverDraftHref(discoverPrompt(task, items, text)))
  const WatchIcon = watchlist?.saved ? BookmarkCheck : BookmarkPlus

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="bg-card border-input h-8 gap-1.5 rounded-full">
            {items.length > 0 ? (
              <><MessageSquareText aria-hidden className="size-4" strokeWidth={1.8} /> Ask Orlon</>
            ) : "Search actions"}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} className="min-w-48">
          {items.length > 0 && (
            <>
              <DropdownMenuItem onSelect={() => { setQuestion(""); setQuestionOpen(true) }}>
                <MessageSquareText aria-hidden className="size-4" strokeWidth={1.8} />
                Ask a follow-up
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => ask("brief")}>
                <FileText aria-hidden className="size-4" strokeWidth={1.8} />
                Summarize the results
              </DropdownMenuItem>
              {items.length > 1 ? (
                <>
                  <DropdownMenuItem onSelect={() => ask("compare")}>
                    <Scale aria-hidden className="size-4" strokeWidth={1.8} />
                    Compare top matches
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => ask("shortlist")}>
                    <ListChecks aria-hidden className="size-4" strokeWidth={1.8} />
                    Make a shortlist
                  </DropdownMenuItem>
                </>
              ) : (
                <DropdownMenuItem onSelect={() => ask("apply")}>
                  <ListChecks aria-hidden className="size-4" strokeWidth={1.8} />
                  Plan my application
                </DropdownMenuItem>
              )}
            </>
          )}
          {watchlist && (
            <>
              {items.length > 0 && <DropdownMenuSeparator />}
              <DropdownMenuItem disabled={watchlist.pending} onSelect={watchlist.onSelect}>
                <WatchIcon aria-hidden className="size-4" strokeWidth={1.8} />
                {watchlist.saved ? "Open saved search" : "Save search"}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={questionOpen} onOpenChange={setQuestionOpen}>
        <DialogContent className="gap-4 sm:max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle>Ask about these results</DialogTitle>
            <DialogDescription>Orlon will have the top {Math.min(items.length, 4)} {items.length === 1 ? "listing" : "listings"} in Chat.</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              if (!question.trim()) return
              setQuestionOpen(false)
              ask("follow-up", question)
            }}
          >
            <Textarea
              aria-label="Question about these results"
              placeholder="Which ones can I apply to without a team?"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              maxLength={400}
              rows={3}
              className="bg-card resize-none rounded-xl"
            />
            <Button type="submit" disabled={!question.trim()} className="self-end rounded-full">
              Continue in Chat
              <ArrowUpRight aria-hidden className="size-4" strokeWidth={1.8} />
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
