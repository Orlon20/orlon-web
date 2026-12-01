/**
 * The error every layer uses to say "this account has spent its allowance".
 *
 * It lives on its own so the usage logic (server-side, no browser code) can
 * throw it without importing the client API module and its Supabase browser
 * client. `lib/api` re-exports it, so existing imports keep working.
 */
export class UsageLimitError extends Error {
  code: string
  constructor(message: string) {
    super(message)
    this.code = "DAILY_LIMIT_REACHED"
  }
}
