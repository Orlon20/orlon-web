import type { Opportunity } from "./discover"

export type ExpandedSectionKey =
  | "recommended"
  | "recent"
  | "remote"
  | "internships"
  | "scholarships"
  | "deadlines"

export type ExpandedSection = {
  key: ExpandedSectionKey
  items: Opportunity[]
}

/** Six fills every desktop row; a section with two or fewer cards is noise. */
export const EXPANDED_SECTION_LIMIT = 6
export const EXPANDED_SECTION_MIN = 3

const clean = (value: string | null | undefined) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")

/** Same title at the same place and organization is the same listing. */
export function opportunityKey(item: Opportunity) {
  return [item.title, item.organization, item.location].map(clean).join("|")
}

/** The same role posted in several places is still one role in a section. */
function familyKey(item: Opportunity) {
  return [item.title, item.organization].map(clean).join("|")
}

const ORDER: ExpandedSectionKey[] = [
  "recommended",
  "recent",
  "remote",
  "internships",
  "scholarships",
  "deadlines",
]

function deadlineTime(item: Opportunity, now: number) {
  if (!item.deadline) return null
  const value = Date.parse(item.deadline)
  if (!Number.isFinite(value) || value < now) return null
  return value
}

function isRemote(item: Opportunity) {
  return (
    item.remoteType === "remote" ||
    /(^|[^a-z])remote([^a-z]|$)/i.test(item.location ?? "")
  )
}

function relevant(
  key: ExpandedSectionKey,
  item: Opportunity,
  categoryIds: { internships: string | null; scholarships: string | null },
  now: number
) {
  switch (key) {
    case "remote":
      return isRemote(item)
    case "internships":
      return Boolean(
        categoryIds.internships && item.category === categoryIds.internships
      )
    case "scholarships":
      return Boolean(
        categoryIds.scholarships && item.category === categoryIds.scholarships
      )
    case "deadlines":
      return deadlineTime(item, now) !== null
    case "recommended":
    case "recent":
      return true
  }
}

/**
 * Turn the worker's independent result sets into one curated expansion.
 *
 * Each listing belongs to at most one section: the first section in display
 * order that can use it. A section that cannot reach a useful minimum is
 * dropped, and its candidates become available to the sections after it.
 */
export function curateExpandedSections({
  home,
  sources,
  categoryIds,
  now = Date.now(),
}: {
  /** Listings already visible on the home shelves. */
  home: Opportunity[]
  sources: Partial<Record<ExpandedSectionKey, Opportunity[] | null>>
  categoryIds: { internships: string | null; scholarships: string | null }
  now?: number
}): ExpandedSection[] {
  const usedIds = new Set(home.map((item) => item.id))
  const usedKeys = new Set(home.map(opportunityKey))
  const sections: ExpandedSection[] = []

  for (const key of ORDER) {
    const incoming = sources[key]
    if (!incoming?.length) continue

    const ordered =
      key === "deadlines"
        ? [...incoming].sort(
            (a, b) =>
              (deadlineTime(a, now) ?? Number.MAX_SAFE_INTEGER) -
              (deadlineTime(b, now) ?? Number.MAX_SAFE_INTEGER)
          )
        : incoming

    const localIds = new Set<string>()
    const localKeys = new Set<string>()
    const families = new Map<string, number>()
    const picked: Opportunity[] = []
    for (const item of ordered) {
      if (!item?.id) continue
      const identity = opportunityKey(item)
      const family = familyKey(item)
      if (
        usedIds.has(item.id) ||
        usedKeys.has(identity) ||
        localIds.has(item.id) ||
        localKeys.has(identity) ||
        (families.get(family) ?? 0) >= 2 ||
        !relevant(key, item, categoryIds, now)
      )
        continue
      localIds.add(item.id)
      localKeys.add(identity)
      families.set(family, (families.get(family) ?? 0) + 1)
      picked.push(item)
      if (picked.length >= EXPANDED_SECTION_LIMIT) break
    }

    if (picked.length < EXPANDED_SECTION_MIN) continue
    for (const item of picked) {
      usedIds.add(item.id)
      usedKeys.add(opportunityKey(item))
    }
    sections.push({ key, items: picked })
  }

  return sections
}
