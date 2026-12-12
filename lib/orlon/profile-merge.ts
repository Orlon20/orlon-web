export type OrlonProfileFields = {
  name: string | null
  color: string | null
  image: string | null
}

/**
 * Merge a freshly fetched profile with the one already on screen.
 *
 * A refetch can land with a stale payload (e.g. the profile endpoint read
 * back before a just-saved photo write is visible, or a response already
 * in flight when an optimistic patch was applied). A null field in that
 * payload must never erase a known value like the display name — names
 * and photos are only ever set through this API, never deleted, so a
 * fetched null means "not in this payload", not "cleared".
 */
export function mergeProfile(
  current: OrlonProfileFields | null | undefined,
  next: OrlonProfileFields | null
): OrlonProfileFields | null {
  if (!next) return current ?? null
  if (!current) return next
  return {
    name: next.name ?? current.name,
    color: next.color ?? current.color,
    image: next.image ?? current.image,
  }
}
