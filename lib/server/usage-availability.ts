/**
 * Whether a chat request must be refused because usage tracking is missing.
 *
 * Usage tracking is what enforces the daily allowance, so losing it is not a
 * degraded mode: it would turn every account into an unlimited one. When the
 * database is expected but the identity check came back empty, the request is
 * refused rather than answered for free.
 *
 * `next dev` on a machine with no Supabase configured is the one exception:
 * there is no allowance to spend and no account to spend it from, and refusing
 * every message would make local work impossible.
 */
export function shouldRefuseUntrackedChat({
  isSupabaseEnabled,
  nodeEnv,
}: {
  isSupabaseEnabled: boolean
  nodeEnv: string | undefined
}): boolean {
  // Supabase is configured: an empty client means the check failed, not that
  // this deployment runs untracked.
  if (isSupabaseEnabled) return true
  // Nothing is configured, and this is a real deployment: refuse.
  return nodeEnv !== "development"
}
