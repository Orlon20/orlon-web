import type { LegalSection } from "@/lib/legal"

/**
 * The reading layout for a legal document: a title block, the sections
 * themselves, and a quiet contents rail on wide screens. Long policies are
 * easier to scan when the section list stays in view, and the rail is hidden
 * on phones where the document is read top to bottom anyway.
 */
export function PublicArticle({
  title,
  intro,
  sections,
  children,
}: {
  title: string
  intro: string
  sections?: Pick<LegalSection, "id" | "title">[]
  children: React.ReactNode
}) {
  return (
    <div className="min-[960px]:grid min-[960px]:grid-cols-[minmax(0,1fr)_13rem] min-[960px]:items-start min-[960px]:gap-14">
      <article className="min-w-0">
        <header className="border-border/60 border-b pb-7">
          <h1 className="text-[30px] leading-[1.15] font-semibold tracking-tight text-balance md:text-[38px]">
            {title}
          </h1>
          <p className="text-muted-foreground mt-3 text-[12px] tabular-nums">
            {intro}
          </p>
        </header>
        <div className="prose dark:prose-invert mt-9 max-w-none text-[15px] leading-7 prose-headings:scroll-mt-24 prose-headings:font-semibold prose-headings:tracking-tight prose-h2:mt-11 prose-h2:mb-3 prose-h2:text-[1.1rem] prose-h3:mt-7 prose-h3:mb-2 prose-h3:text-base prose-p:my-3 prose-li:my-1 prose-a:text-foreground prose-a:underline prose-a:decoration-border prose-a:underline-offset-4 prose-a:transition-colors hover:prose-a:decoration-foreground">
          {children}
        </div>
      </article>

      {sections && sections.length > 1 && (
        <nav
          aria-label="On this page"
          className="mt-12 hidden min-[960px]:sticky min-[960px]:top-24 min-[960px]:mt-0 min-[960px]:block print:hidden"
        >
          <p className="text-muted-foreground mb-3 text-meta font-medium tracking-[0.08em] uppercase">
            On this page
          </p>
          <ol className="border-border/60 space-y-px border-l">
            {sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="text-muted-foreground hover:border-foreground/40 hover:text-foreground focus-visible:ring-ring -ml-px block border-l border-transparent py-1.5 pl-3 text-[12px] leading-4 transition-colors outline-none focus-visible:ring-[3px]"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </div>
  )
}

/** The closing note: where to ask about the document, and the sibling policy. */
export function LegalNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="border-border/60 bg-muted/30 mt-12 rounded-xl border px-4 py-3.5 text-[13px] leading-6">
      {children}
    </div>
  )
}
