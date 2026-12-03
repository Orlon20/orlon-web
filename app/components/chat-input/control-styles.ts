/**
 * One treatment for every composer control (+, model, Search, mic): the
 * shared soft chip (--chip), brighter on hover and press. No outline, so the
 * pills sit quietly on the composer instead of glowing.
 */
export const COMPOSER_CONTROL =
  "h-9 rounded-full border border-transparent bg-(--chip) text-foreground/85 shadow-none hover:bg-(--chip-hover) hover:text-foreground active:bg-(--chip-active) active:scale-[0.97] transition-[background-color,color,scale] duration-(--duration-hover) dark:border-transparent dark:bg-(--chip) dark:hover:bg-(--chip-hover) dark:active:bg-(--chip-active)"
