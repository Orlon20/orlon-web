import { getSources } from "@/app/components/chat/get-sources"
import { SourcesList } from "@/app/components/chat/sources-list"
import type { Tables } from "@/app/types/database.types"
import { Message, MessageContent } from "@/components/prompt-kit/message"
import { cn } from "@/lib/utils"
import type { Message as MessageAISDK } from "@ai-sdk/react"
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr"
import Link from "next/link"
import { Header } from "./header"

type MessageType = Tables<"messages">

type ArticleProps = {
  date: string
  title: string
  subtitle: string
  messages: MessageType[]
}

export default function Article({
  date,
  title,
  subtitle,
  messages,
}: ArticleProps) {
  // `created_at` is nullable, so an older or imported chat can arrive with an
  // empty date. `new Date("").toISOString()` throws and would 500 the whole
  // public share page, so parse once and guard.
  const created = new Date(date)
  const valid = date.length > 0 && !Number.isNaN(created.getTime())
  const pad = (value: number) => String(value).padStart(2, "0")
  const day = valid
    ? `${created.getFullYear()}-${pad(created.getMonth() + 1)}-${pad(created.getDate())}`
    : undefined

  return (
    <>
      <Header />
      <div className="mx-auto max-w-3xl px-4 pt-12 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pt-24">
        {valid && (
          <div className="mb-8 flex items-center justify-center gap-2 text-sm font-medium">
            <time dateTime={day} className="text-foreground">
              {created.toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </time>
          </div>
        )}

        <h1 className="mb-4 text-center text-4xl font-medium tracking-tight md:text-5xl">
          {title}
        </h1>

        <p className="text-foreground mb-8 text-center text-lg">{subtitle}</p>

        <div className="fixed bottom-6 left-0 z-(--z-nav) flex w-full justify-center">
          {/* One interactive element: a link styled as the pill. A <Button>
              inside the <Link> nested a button in an anchor, which is
              invalid HTML and drops the press feedback. */}
          <Link
            href="/"
            className="bg-card/85 text-foreground border-border/70 ease-standard group focus-visible:ring-ring flex h-12 w-full max-w-36 items-center justify-between rounded-full border py-2 pr-2 pl-4 shadow-elevated backdrop-blur-md transition-[transform,background-color,box-shadow] duration-(--duration-hover) outline-none hover:scale-[1.02] focus-visible:ring-[3px] active:scale-[0.98]"
          >
            Ask Orlon{" "}
            <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-full transition-opacity group-hover:opacity-90">
              <ArrowUpRight aria-hidden className="h-4 w-4" />
            </span>
          </Link>
        </div>
        <div className="mt-20 w-full">
          {messages.map((message) => {
            const parts = message?.parts as MessageAISDK["parts"]
            const sources = getSources(parts)

            return (
              <div key={message.id}>
                <Message
                  key={message.id}
                  className={cn(
                    "mb-4 flex flex-col gap-0",
                    message.role === "assistant" && "w-full items-start",
                    message.role === "user" && "w-full items-end"
                  )}
                >
                  <MessageContent
                    markdown={true}
                    className={cn(
                      message.role === "user" && "bg-accent text-foreground",
                      message.role === "assistant" &&
                        "w-full min-w-full bg-transparent",
                      "prose-h1:scroll-m-20 prose-h1:text-2xl prose-h1:font-semibold prose-h2:mt-8 prose-h2:scroll-m-20 prose-h2:text-xl prose-h2:mb-3 prose-h2:font-medium prose-h3:scroll-m-20 prose-h3:text-base prose-h3:font-medium prose-h4:scroll-m-20 prose-h5:scroll-m-20 prose-h6:scroll-m-20 prose-strong:font-medium prose-table:block prose-table:overflow-x-auto"
                    )}
                  >
                    {message.content!}
                  </MessageContent>
                </Message>
                {sources && sources.length > 0 && (
                  <SourcesList sources={sources} />
                )}
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
