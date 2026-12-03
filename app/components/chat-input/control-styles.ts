/**
 * One treatment for every composer control (+, model, Search, mic): a soft
 * filled pill with a hairline edge, so each control reads as a distinct,
 * tappable piece sitting on the composer, and a brighter fill on hover.
 */
export const COMPOSER_CONTROL =
  "h-9 rounded-full border border-foreground/[0.07] bg-foreground/[0.045] text-foreground/90 shadow-none hover:bg-foreground/[0.09] hover:text-foreground active:bg-foreground/[0.12] transition-[background-color,border-color,color,scale] duration-(--duration-hover) active:scale-[0.97] dark:border-white/[0.07] dark:bg-white/[0.06] dark:hover:bg-white/[0.1] dark:active:bg-white/[0.13]"
