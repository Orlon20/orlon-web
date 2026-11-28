/** Which Discover category a plain-language request names, if any. */

// The same category words Discover's own search understands (its
// CATEGORY_WORDS), checked in the same order. A category the person named is
// passed as a hard filter, so "online hackathons" stays hackathons instead
// of being read as remote work.
const CATEGORY_WORDS: [string, RegExp][] = [
  ["internships", /\b(intern(ship)?s?|co-?op|placement|summer program)\b/i],
  ["scholarships", /\b(scholarships?|bursar(y|ies)|tuition (help|award))\b/i],
  ["grants", /\b(grants?|funding|non-?dilutive)\b/i],
  ["hackathons", /\b(hackathons?|hack ?days?|coding (competitions?|challenges?)|game jams?)\b/i],
  ["startups", /\b(accelerators?|incubators?|founder (programs?|fellowships?)|startup (programs?|school))\b/i],
  ["events", /\b(events?|conferences?|meetups?|workshops?|summits?)\b/i],
  ["jobs", /\b(jobs?|roles?|positions?|careers?|hiring|employment|freelance)\b/i],
]

export function categoryOf(text: string): string | null {
  for (const [id, re] of CATEGORY_WORDS) if (re.test(text)) return id
  return null
}


// Conversational words Discover's search shouldn't see; a sentence like
// "find me some hackathons I can join" makes it relax and lose the topic.
const FILLER = new Set(
  "a an and any are as at be best by can could do does dont doesn't find for from get give good help i i'm im in into is it its join just let like look looking me my need of on or please recommend show some suggest that the their them there these this to want was what where which who with would you your".split(
    " "
  )
)

/** The search words in a chat message: its topic, without the chatter. */
export function searchTerms(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w && !FILLER.has(w))
    .slice(0, 12)
    .join(" ")
}
