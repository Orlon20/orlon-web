import {
  MonidError,
  isMonidConfigured,
  monidPrices,
  monidSocialComments,
  monidSocialProfile,
  monidSocialSearch,
  monidSocialTranscript,
  monidWebFetch,
  monidWebSearch,
  platformOfUrl,
  type SocialPlatform,
} from "./monid"

/**
 * Free Monid tools for Orlon Code.
 *
 * The Monid key never ships in the desktop app, so Orlon Code calls this
 * proxy with the signed-in person's own Orlon token and the key stays
 * server-side, exactly like connected apps (code-apps.ts). Only the
 * allowlisted free tools run, always with `maxCost: 0` pinned upstream.
 */
export type CodeMonidRequest = {
  tool: string
  arguments: Record<string, unknown>
}

const PLATFORMS: SocialPlatform[] = ["reddit", "tiktok", "youtube", "x", "instagram", "linkedin"]

const invalid = (message: string) => new MonidError(message, 400)
const notFound = () => new MonidError("Not found.", 404)

function platformArg(value: unknown): SocialPlatform | undefined {
  if (typeof value !== "string") return undefined
  const lower = value.trim().toLowerCase()
  return (PLATFORMS as string[]).includes(lower) ? (lower as SocialPlatform) : undefined
}

function stringArg(value: unknown, max: number): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined
}

function stringArrayArg(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems)
}

export async function handleCodeMonid(request: CodeMonidRequest): Promise<unknown> {
  if (!(await isMonidConfigured())) {
    throw new MonidError("Live tools are not available right now.", 503)
  }
  const args = request.arguments ?? {}
  switch (request.tool) {
    case "MONID_WEB_SEARCH": {
      const query = stringArg(args.query, 500)
      if (!query) throw invalid("Give MONID_WEB_SEARCH a query.")
      const { results } = await monidWebSearch(query, stringArg(args.purpose, 2000))
      return { results }
    }
    case "MONID_WEB_FETCH": {
      const urls = stringArrayArg(args.urls, 10, 2000)
      if (urls.length === 0) throw invalid("Give MONID_WEB_FETCH at least one https URL.")
      return monidWebFetch(urls, stringArg(args.purpose, 2000))
    }
    case "MONID_PRICES": {
      const coins = stringArrayArg(args.coins, 10, 80)
      if (coins.length === 0) throw invalid("Give MONID_PRICES at least one coin name.")
      return monidPrices(coins)
    }
    case "MONID_SOCIAL_SEARCH": {
      const platform = platformArg(args.platform)
      const query = stringArg(args.query, 500)
      if (!platform || !query) throw invalid("Give MONID_SOCIAL_SEARCH a platform and a query.")
      const found = await monidSocialSearch(platform, query, {
        limit: typeof args.limit === "number" ? args.limit : undefined,
        postedWithin: typeof args.postedWithin === "string" ? args.postedWithin : undefined,
      })
      return { platform: found.platform, label: found.label, items: found.items, context: found.context }
    }
    case "MONID_SOCIAL_COMMENTS": {
      const platform = platformArg(args.platform) ?? platformOfUrl(stringArg(args.ref, 2000) ?? "")
      const ref = stringArg(args.ref, 2000)
      if (!platform || !ref) throw invalid("Give MONID_SOCIAL_COMMENTS a platform and a post link or ID.")
      const found = await monidSocialComments(platform, ref, typeof args.limit === "number" ? args.limit : 10)
      return { platform: found.platform, label: found.label, items: found.items, context: found.context }
    }
    case "MONID_SOCIAL_TRANSCRIPT": {
      const platform = platformArg(args.platform) ?? platformOfUrl(stringArg(args.ref, 2000) ?? "")
      const ref = stringArg(args.ref, 2000)
      if ((platform !== "youtube" && platform !== "tiktok") || !ref)
        throw invalid("MONID_SOCIAL_TRANSCRIPT works for YouTube and TikTok videos; give the video link or ID.")
      const found = await monidSocialTranscript(platform, ref)
      return { platform: found.platform, label: found.label, items: found.items, context: found.context }
    }
    case "MONID_SOCIAL_PROFILE": {
      const platform = platformArg(args.platform)
      const handle = stringArg(args.handle, 200)
      if (!platform || !handle) throw invalid("Give MONID_SOCIAL_PROFILE a platform and a handle.")
      const found = await monidSocialProfile(platform, handle)
      return { platform: found.platform, label: found.label, items: found.items, context: found.context }
    }
    default:
      throw notFound()
  }
}
