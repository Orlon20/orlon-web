import { cn } from "@/lib/utils"

/**
 * The greeting reveal: each word blurs in and rises a few pixels, one after
 * another.
 *
 * This is a CSS animation rather than a JavaScript one on purpose. The words
 * are in the server HTML with their animation already declared, so the reveal
 * starts on the first frame of a page load — before React hydrates, with no
 * flash of the settled text first. It also means the reveal replays on every
 * new mount: a refresh, a return to a new chat, or a route that shows its own
 * greeting. Reduced-motion readers get the words immediately (the global
 * reduced-motion rule collapses the duration).
 */
export function GreetingReveal({
  text,
  as: Tag = "h1",
  className,
  lang,
  delay = 40,
}: {
  text: string
  as?: "h1" | "h2" | "p" | "div"
  className?: string
  lang?: string
  /** Milliseconds between one word and the next. */
  delay?: number
}) {
  const words = text.split(" ")
  return (
    <Tag
      lang={lang}
      className={cn(
        "relative flex flex-wrap justify-center text-balance",
        className
      )}
    >
      <span
        aria-hidden
        className="greeting-halo pointer-events-none absolute -inset-x-10 -inset-y-6 -z-10 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--foreground)_8%,transparent),transparent)] blur-2xl"
      />
      <span className="sr-only">{text}</span>
      {words.map((word, index) => (
        <span
          key={`${index}-${word}`}
          aria-hidden
          className="greeting-word inline-flex whitespace-pre"
          style={
            {
              "--word-delay": `${index * delay}ms`,
            } as React.CSSProperties
          }
        >
          {index === words.length - 1 ? word : `${word} `}
        </span>
      ))}
    </Tag>
  )
}
