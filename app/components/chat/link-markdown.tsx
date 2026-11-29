export function LinkMarkdown({
  href,
  children,
  ...props
}: React.ComponentProps<"a">) {
  if (!href) return <span {...props}>{children}</span>

  // Check if href is a valid URL
  let domain = ""
  let favicon = ""
  try {
    const url = new URL(href)
    domain = url.hostname
    if (url.protocol === "http:" || url.protocol === "https:") {
      const host = url.hostname.replace(/^www\./, "")
      favicon = `/api/favicon?host=${encodeURIComponent(host)}`
    }
  } catch {
    // If href is not a valid URL (likely a relative path)
    domain = href.split("/").pop() || href
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="bg-muted text-muted-foreground hover:bg-muted-foreground/30 hover:text-primary inline-flex h-5 max-w-32 items-center gap-1 overflow-hidden rounded-full py-0 pr-2 pl-0.5 text-xs leading-none overflow-ellipsis whitespace-nowrap no-underline ease-standard transition-colors duration-(--duration-hover)"
    >
      {favicon ? (
        // eslint-disable-next-line @next/next/no-img-element -- a 14px same-origin icon
        <img
          src={favicon}
          alt=""
          width={14}
          height={14}
          loading="lazy"
          decoding="async"
          onError={(event) => {
            event.currentTarget.style.display = "none"
          }}
          className="size-3.5 rounded-full"
        />
      ) : null}
      <span className="overflow-hidden font-normal text-ellipsis whitespace-nowrap">
        {domain.replace("www.", "")}
      </span>
    </a>
  )
}
