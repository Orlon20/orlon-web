import { UsageLimitError } from "@/lib/usage-limit"
import {
  AUTH_DAILY_MESSAGE_LIMIT,
  DAILY_LIMIT_PRO_MODELS,
  FREE_MODELS_IDS,
  NON_AUTH_DAILY_MESSAGE_LIMIT,
} from "@/lib/config"
import type { SupabaseClient } from "@supabase/supabase-js"

const isFreeModel = (modelId: string) => FREE_MODELS_IDS.includes(modelId)
const isProModel = (modelId: string) => !isFreeModel(modelId)

/**
 * How many times a counter update is retried when another request changed the
 * row first. Each retry re-reads, so a few attempts absorb any real burst;
 * running out means the account is being hammered and is told to retry.
 */
const COUNTER_ATTEMPTS = 8

const USAGE_COLUMNS =
  "message_count, daily_message_count, daily_reset, daily_pro_message_count, daily_pro_reset, anonymous"

type UsageRow = {
  message_count: number | null
  daily_message_count: number | null
  daily_reset: string | null
  daily_pro_message_count: number | null
  daily_pro_reset: string | null
  anonymous: boolean | null
}

/**
 * One consumed message of allowance. Returned by `reserveUsage`, so a request
 * that never reached the model can hand the slot back with `releaseUsage`.
 */
export type UsageReservation = {
  userId: string
  pro: boolean
  /**
   * The counter value this request wrote. A refund only lands while the row
   * still holds it, so the same reservation cannot be handed back twice.
   */
  countAfter: number
}

/**
 * The allowance could not be updated because other requests kept winning the
 * race. Nothing was consumed, so the answer is "try again", never "allowed".
 */
export class UsageBusyError extends Error {
  code = "USAGE_BUSY"
  // Nothing was consumed, so this is a retry, not a refusal: 503 tells the
  // client to try again instead of showing a quota message.
  statusCode = 503
  constructor() {
    super("Usage is being updated by another request. Try again in a moment.")
  }
}

async function readUsage(
  supabase: SupabaseClient,
  userId: string
): Promise<UsageRow> {
  const { data, error } = await supabase
    .from("users")
    .select(USAGE_COLUMNS)
    .eq("id", userId)
    .maybeSingle()

  if (error) {
    throw new Error("Error fetching user data: " + error.message)
  }
  if (!data) {
    throw new Error("User record not found for id: " + userId)
  }
  return data as UsageRow
}

function isNewUtcDay(now: Date, lastReset: string | null): boolean {
  if (!lastReset) return true
  const last = new Date(lastReset)
  return (
    now.getUTCFullYear() !== last.getUTCFullYear() ||
    now.getUTCMonth() !== last.getUTCMonth() ||
    now.getUTCDate() !== last.getUTCDate()
  )
}

function dailyLimitFor(row: UsageRow): number {
  return row.anonymous
    ? NON_AUTH_DAILY_MESSAGE_LIMIT
    : AUTH_DAILY_MESSAGE_LIMIT
}

/**
 * Take one message from an allowance, atomically.
 *
 * The old code read the count, compared it to the limit, and later wrote
 * `count + 1` — separate round trips. Concurrent requests all read the same
 * value, so a burst could spend the last slot many times over and every write
 * could overwrite the previous one. Here the update only lands if the row
 * still holds exactly the values that were read (a compare-and-swap on the row
 * itself). Postgres serialises the two writers, so exactly one of them can win
 * any given step; the loser re-reads and tries again.
 *
 * Returns the counter value it wrote, or null when the allowance is spent.
 */
async function takeSlot(
  supabase: SupabaseClient,
  userId: string,
  pro: boolean,
  limit: number | null
): Promise<number | null> {
  for (let attempt = 0; attempt < COUNTER_ATTEMPTS; attempt++) {
    const row = await readUsage(supabase, userId)
    const now = new Date()
    const observedCount = pro
      ? row.daily_pro_message_count
      : row.daily_message_count
    const observedReset = pro ? row.daily_pro_reset : row.daily_reset
    const fresh = isNewUtcDay(now, observedReset)
    const count = fresh ? 0 : observedCount ?? 0

    if (limit !== null && count >= limit) return null

    const next = count + 1
    const patch = pro
      ? {
          daily_pro_message_count: next,
          last_active_at: now.toISOString(),
          ...(fresh ? { daily_pro_reset: now.toISOString() } : {}),
        }
      : {
          daily_message_count: next,
          last_active_at: now.toISOString(),
          ...(fresh ? { daily_reset: now.toISOString() } : {}),
        }

    let query = supabase.from("users").update(patch).eq("id", userId)
    // The reset stamp is part of the swap too: a request that saw "yesterday"
    // must not overwrite a count another request already reset for today.
    query =
      observedReset === null
        ? query.is(pro ? "daily_pro_reset" : "daily_reset", null)
        : query.eq(pro ? "daily_pro_reset" : "daily_reset", observedReset)
    query =
      observedCount === null
        ? query.is(pro ? "daily_pro_message_count" : "daily_message_count", null)
        : query.eq(pro ? "daily_pro_message_count" : "daily_message_count", observedCount)

    const { data, error } = await query.select("id")
    if (error) {
      throw new Error("Failed to update usage: " + error.message)
    }
    // One row means the swap landed. Zero rows means another writer got there
    // first, so the read is no longer current and the loop must re-read.
    if (Array.isArray(data) && data.length === 1) return next
  }
  throw new UsageBusyError()
}

/**
 * Add one to the lifetime counter, atomically, without a limit.
 *
 * This number is a statistic, not an allowance: nothing reads it to decide
 * whether a request may run. It is kept because the account pages and the
 * database have always carried it, and a silent gap in it is a bug people
 * notice months later.
 */
export async function recordTotalMessages(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  for (let attempt = 0; attempt < COUNTER_ATTEMPTS; attempt++) {
    const row = await readUsage(supabase, userId)
    const observed = row.message_count
    let query = supabase
      .from("users")
      .update({
        message_count: (observed ?? 0) + 1,
        last_active_at: new Date().toISOString(),
      })
      .eq("id", userId)
    query =
      observed === null
        ? query.is("message_count", null)
        : query.eq("message_count", observed)

    const { data, error } = await query.select("id")
    if (error) throw new Error("Failed to update usage: " + error.message)
    if (Array.isArray(data) && data.length === 1) return
  }
  throw new UsageBusyError()
}

/**
 * Checks the user's daily usage without consuming any of it.
 *
 * Only for flows that create something and charge later (creating a chat).
 * The chat route reserves instead, so nothing can be spent twice.
 *
 * @throws UsageLimitError if the daily limit is reached, or a generic Error if checking fails.
 */
export async function checkUsage(supabase: SupabaseClient, userId: string) {
  const userData = await readUsage(supabase, userId)
  const dailyLimit = dailyLimitFor(userData)
  const dailyCount = isNewUtcDay(new Date(), userData.daily_reset)
    ? 0
    : userData.daily_message_count || 0

  if (dailyCount >= dailyLimit) {
    throw new UsageLimitError("Daily message limit reached.")
  }

  return { userData, dailyCount, dailyLimit }
}

/**
 * Take one message from the account's allowance, atomically.
 *
 * Call this before inference starts, never after it. Concurrent requests
 * racing for the last message of the day cannot both proceed unless the limit
 * really allows it, a request that cannot reserve is refused before any model
 * is called, and a cancelled request has already paid for the tokens it may
 * have produced.
 *
 * @throws UsageLimitError when the allowance is spent.
 * @throws UsageBusyError when the row could not be updated after several tries.
 */
export async function reserveUsage(
  supabase: SupabaseClient,
  userId: string,
  modelId: string,
  isAuthenticated: boolean
): Promise<UsageReservation> {
  const pro = isProModel(modelId)
  if (pro && !isAuthenticated) {
    throw new UsageLimitError("You must log in to use this model.")
  }

  // Which allowance applies depends on the account, and the atomic step below
  // needs the number up front. Reading it first is safe: the swap still
  // compares against the counter itself, so a stale limit cannot let a spent
  // allowance through by more than the read-to-write window.
  const limit = pro
    ? DAILY_LIMIT_PRO_MODELS
    : dailyLimitFor(await readUsage(supabase, userId))

  const taken = await takeSlot(supabase, userId, pro, limit)
  if (taken === null) {
    throw new UsageLimitError(
      pro ? "Daily Pro model limit reached." : "Daily message limit reached."
    )
  }
  return { userId, pro, countAfter: taken }
}

/**
 * Give a reserved slot back when the answer never started.
 *
 * The refund only lands while the counter still holds the value this
 * reservation wrote. If another request has moved it since, the slot is left
 * alone: refunding the wrong message, or refunding the same one twice, would
 * hand out allowance that was never earned. A missed refund costs one message;
 * a duplicated one is free usage.
 */
export async function releaseUsage(
  supabase: SupabaseClient,
  reservation: UsageReservation
): Promise<void> {
  const column = reservation.pro
    ? "daily_pro_message_count"
    : "daily_message_count"
  const resetColumn = reservation.pro ? "daily_pro_reset" : "daily_reset"

  const row = await readUsage(supabase, reservation.userId)
  // A new day already reset the counter: there is nothing to give back.
  if (isNewUtcDay(new Date(), row[resetColumn])) return
  const observed = row[column]
  if (observed !== reservation.countAfter) return

  const reset = row[resetColumn]
  const refund = supabase
    .from("users")
    .update({ [column]: observed - 1 })
    .eq("id", reservation.userId)
    .eq(column, observed)
  // Include the reset stamp in the compare-and-swap: a midnight reset (and a
  // new reservation landing on the same count) must not be refunded. A null
  // stamp needs `is`, not `eq`, or the filter never matches.
  const { error } = await (reset === null
    ? refund.is(resetColumn, null)
    : refund.eq(resetColumn, reset)
  ).select("id")

  if (error) {
    console.error("Failed to return the reserved message:", error.message)
  }
}

/**
 * Increments both overall and daily message counters for a user.
 *
 * Kept for callers outside the chat route. The swap makes it safe to run
 * concurrently with itself and with `reserveUsage`.
 */
export async function incrementUsage(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  await takeSlot(supabase, userId, false, null)
  await recordTotalMessages(supabase, userId)
}

export async function checkProUsage(supabase: SupabaseClient, userId: string) {
  const userData = await readUsage(supabase, userId)
  const dailyProCount = isNewUtcDay(new Date(), userData.daily_pro_reset)
    ? 0
    : userData.daily_pro_message_count || 0

  if (dailyProCount >= DAILY_LIMIT_PRO_MODELS) {
    throw new UsageLimitError("Daily Pro model limit reached.")
  }

  return { dailyProCount, limit: DAILY_LIMIT_PRO_MODELS }
}

export async function incrementProUsage(
  supabase: SupabaseClient,
  userId: string
) {
  await takeSlot(supabase, userId, true, null)
}

export async function checkUsageByModel(
  supabase: SupabaseClient,
  userId: string,
  modelId: string,
  isAuthenticated: boolean
) {
  if (isProModel(modelId)) {
    if (!isAuthenticated) {
      throw new UsageLimitError("You must log in to use this model.")
    }
    return await checkProUsage(supabase, userId)
  }

  return await checkUsage(supabase, userId)
}

export async function incrementUsageByModel(
  supabase: SupabaseClient,
  userId: string,
  modelId: string,
  isAuthenticated: boolean
) {
  if (isProModel(modelId)) {
    if (!isAuthenticated) return
    return await incrementProUsage(supabase, userId)
  }

  return await incrementUsage(supabase, userId)
}
