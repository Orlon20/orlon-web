/**
 * The staging build is a real account test surface, not a second way to
 * create or change live data. The server enforces this in proxy.ts; this
 * flag only removes actions that would certainly fail.
 */
export const READ_ONLY_STAGING =
  process.env.NEXT_PUBLIC_ORLON_READ_ONLY === "1"
