import type { Database } from "@/app/types/database.types"
import {
  AUTH_DAILY_MESSAGE_LIMIT,
  DAILY_LIMIT_PRO_MODELS,
  NON_AUTH_DAILY_MESSAGE_LIMIT,
} from "@/lib/config"
import { validateUserIdentity } from "@/lib/server/api"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import { createClient } from "@/lib/supabase/server"
import type { SupabaseClient } from "@supabase/supabase-js"

type Supabase = SupabaseClient<Database>

export type UsageIdentity = {
  userId: string
  isAuthenticated: boolean
  /** The session the id came from, already verified by `auth.getUser()`. */
  session: Supabase
}

/**
 * Resolve who is asking from the Supabase session cookie, never from the query
 * string. A guest id only identifies an anonymous row; it is not a credential,
 * so accepting one from the caller would let anyone read another guest's
 * counters.
 */
export async function resolveUsageIdentity(): Promise<
  UsageIdentity | "unavailable" | "unauthorized"
> {
  if (!isSupabaseEnabled) return "unavailable"

  const session = await createClient()
  if (!session) return "unavailable"

  const { data, error } = await session.auth.getUser()
  if (error || !data?.user?.id) return "unauthorized"

  return {
    userId: data.user.id,
    isAuthenticated: data.user.is_anonymous !== true,
    session,
  }
}

export async function getMessageUsage(
  userId: string,
  isAuthenticated: boolean,
  session?: Supabase
) {
  // A session passed in was already checked with `auth.getUser()`, so avoid a
  // second auth round trip. Anything else goes through the full validation.
  const supabase =
    isAuthenticated && session
      ? session
      : await validateUserIdentity(userId, isAuthenticated)
  if (!supabase) return null

  const { data, error } = await supabase
    .from("users")
    .select("daily_message_count, daily_pro_message_count")
    .eq("id", userId)
    .maybeSingle()

  if (error || !data) {
    throw new Error(error?.message || "Failed to fetch message usage")
  }

  const dailyLimit = isAuthenticated
    ? AUTH_DAILY_MESSAGE_LIMIT
    : NON_AUTH_DAILY_MESSAGE_LIMIT

  const dailyCount = data.daily_message_count || 0
  const dailyProCount = data.daily_pro_message_count || 0

  return {
    dailyCount,
    dailyProCount,
    dailyLimit,
    remaining: dailyLimit - dailyCount,
    remainingPro: DAILY_LIMIT_PRO_MODELS - dailyProCount,
  }
}
