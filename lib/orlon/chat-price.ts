/** Metered MartLLM Chat accepts positive USD prices per million tokens within these rails. */
export function withinChatPrice(input: unknown, output: unknown): boolean {
  return typeof input === "number" && input > 0 && input <= 2.5 &&
    typeof output === "number" && output > 0 && output <= 10
}
