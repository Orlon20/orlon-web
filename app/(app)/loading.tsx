/**
 * Shown only while a page that wasn't prefetched is still on its way.
 * Most switches never see it (see NavPrefetch and staleTimes). When one does,
 * it stays blank for the first 180ms, so a quick load doesn't flash, then a
 * few quiet bars fade in where content will appear.
 */
export default function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex w-full max-w-[760px] flex-col gap-3 px-6 pt-[calc(var(--spacing-app-header)+2.5rem)]"
    >
      <span className="sr-only">Loading</span>
      <div className="orlon-route-loading flex flex-col gap-3" aria-hidden>
        <div className="bg-foreground/[0.06] h-7 w-48 rounded-lg" />
        <div className="bg-foreground/[0.045] h-4 w-80 max-w-full rounded-md" />
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="bg-foreground/[0.04] h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    </div>
  )
}
