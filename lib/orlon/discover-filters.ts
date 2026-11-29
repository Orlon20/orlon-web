export type Filters = {
  category: string
  q: string
  location: string
  experience: string
  deadline: string
  sort: string
  region: string
}

export const EMPTY_FILTERS: Filters = {
  category: "all",
  q: "",
  location: "",
  experience: "",
  deadline: "",
  sort: "relevance",
  region: "",
}

export function hasRefinements(f: Filters) {
  return Boolean(
    f.location ||
      f.experience ||
      f.deadline ||
      f.region ||
      f.sort !== "relevance"
  )
}

export function discoverSearchBody(f: Filters, page: number, size = 12) {
  const out: Record<string, string> = { page: String(page), size: String(size) }
  if (f.category !== "all") out.category = f.category
  if (f.q.trim()) out.q = f.q.trim()
  if (f.location) out.location = f.location
  if (f.experience) out.experience = f.experience
  if (f.deadline) out.deadline = f.deadline
  if (f.region.trim()) out.region = f.region.trim()
  if (f.sort !== "relevance") out.sort = f.sort
  return out
}

