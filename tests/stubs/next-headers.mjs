/**
 * Test-only stand-in for Next's request-scoped cookie store. Route tests call
 * the handlers directly, so only the pure CSRF helpers are needed.
 */
export function cookies() {
  throw new Error("next/headers is not available in route tests")
}
