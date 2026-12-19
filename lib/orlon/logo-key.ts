// Model ids use short maker prefixes; the logo source is keyed by the maker's
// Hugging Face organisation.
const LOGO_ALIASES: Record<string, string> = {
  "z-ai": "zai-org",
  deepseek: "deepseek-ai",
  minimax: "minimaxai",
  "meta-llama": "meta",
  "stepfun-ai": "stepfun",
}

export function resolveLogoKey(key: string): string {
  return LOGO_ALIASES[key] ?? key
}
