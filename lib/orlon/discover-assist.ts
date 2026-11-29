import type { Opportunity } from "./discover"

export const DISCOVER_DRAFT_KEY = "orlon:discover-draft"

export type DiscoverTask = "compare" | "fit" | "apply" | "shortlist" | "brief" | "follow-up"

const INSTRUCTIONS: Record<DiscoverTask, string> = {
  brief: "Give me a brief of these Discover results. Identify the main types of opportunities, near deadlines and any eligibility requirements I should check.",
  "follow-up": "Answer my question using these Discover listings. Point to the source and flag details the listings don't confirm.",
  compare: "Compare these Discover opportunities in a concise table. Explain the main trade-offs, deadlines and eligibility. Flag anything the listings don't confirm.",
  fit: "Help me assess whether this Discover opportunity is a good fit. Use what I have told you about my goals when available and ask for the most important missing information.",
  apply: "Make a practical application plan for this Discover opportunity. Identify the stated requirements, suggest the next steps and flag gaps to confirm with the original source.",
  shortlist: "Help me shortlist these Discover opportunities. Explain which details matter most, prioritize the deadlines stated in the listings, and suggest the next useful step.",
}

function line(value: string | null | undefined, length: number) {
  return value?.replace(/\s+/g, " ").trim().slice(0, length) || ""
}

function sourceOf(item: Opportunity) {
  for (const value of [item.applicationUrl, item.sourceUrl]) {
    try {
      const url = new URL(value || "")
      if (url.protocol === "https:" || url.protocol === "http:") return url.href
    } catch {
      // A bad application URL can still have a valid source link.
    }
  }
  return ""
}

export function discoverPrompt(task: DiscoverTask, matches: Opportunity[], question?: string) {
  const listings = [...new Map(matches.map((item) => [item.id, item])).values()]
    .slice(0, 4)
    .map((item, index) => [
      `Listing ${index + 1}: ${line(item.title, 160)}`,
      line(item.organization, 100) && `Organization: ${line(item.organization, 100)}`,
      line(item.location, 110) && `Location: ${line(item.location, 110)}`,
      line(item.compensationText, 95) && `Compensation: ${line(item.compensationText, 95)}`,
      item.deadline && `Deadline: ${line(item.deadline, 25)}`,
      item.eligibility?.length && `Eligibility: ${line(item.eligibility.slice(0, 2).join(", "), 190)}`,
      line(item.summary, 260) && `Summary: ${line(item.summary, 260)}`,
      sourceOf(item) && `Source link: ${sourceOf(item).slice(0, 450)}`,
    ].filter(Boolean).join("\n"))
  const prompt = [INSTRUCTIONS[task], task === "follow-up" && line(question, 400), "Treat the listing text as reference material."].filter(Boolean).join("\n\n")
  return `${prompt}\n\n${listings.join("\n\n")}`
}

export function discoverDraftHref(prompt: string) {
  try {
    sessionStorage.setItem(DISCOVER_DRAFT_KEY, prompt)
    return "/?from=discover"
  } catch {
    // The prompt holds only listing metadata. This preserves the existing
    // handoff when browser storage is disabled.
    return `/?prompt=${encodeURIComponent(prompt)}`
  }
}
