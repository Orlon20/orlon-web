/**
 * One treatment for every composer control (+, model, Search, mic): the
 * shared soft chip (--chip), brighter on hover and press. No outline, so the
 * pills sit quietly on the composer instead of glowing.
 */
export const COMPOSER_CONTROL =
  "h-9 rounded-full border border-black/[0.06] bg-(--chip) text-foreground/85 shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] hover:bg-(--chip-hover) hover:text-foreground active:bg-(--chip-active) active:scale-[0.97] transition-[background-color,color,border-color,scale,box-shadow] duration-(--duration-hover) dark:border-white/[0.09] dark:bg-white/[0.045] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] dark:hover:border-white/[0.16] dark:hover:bg-white/[0.085] dark:active:bg-(--chip-active)"
