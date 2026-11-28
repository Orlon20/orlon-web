export function PublicArticle({
  title,
  intro,
  children,
}: {
  title: string
  intro: string
  children: React.ReactNode
}) {
  return (
    <article>
      <header className="mb-10">
        <h1 className="text-[30px] leading-9 font-semibold tracking-tight text-balance md:text-4xl md:leading-[1.15]">
          {title}
        </h1>
        <p className="text-muted-foreground mt-3 max-w-2xl text-[15px] leading-7 text-pretty">
          {intro}
        </p>
      </header>
      <div className="prose dark:prose-invert max-w-none text-[15px] leading-7 prose-headings:scroll-mt-24 prose-headings:font-semibold prose-headings:tracking-tight prose-h2:mt-10 prose-h2:mb-3 prose-h2:text-[1.15rem] prose-h3:mt-7 prose-h3:mb-2 prose-h3:text-base prose-p:my-3 prose-li:my-1 prose-a:text-foreground prose-a:underline-offset-4">
        {children}
      </div>
    </article>
  )
}
