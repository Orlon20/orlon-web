/**
 * One surface for every bordered composer control (+, model, Search), so they
 * share height, border, fill, hover and press without per-button tweaks.
 */
export const COMPOSER_CONTROL =
  "h-9 rounded-full border border-border/80 dark:border-solid dark:border-border/75 bg-transparent text-foreground shadow-none dark:bg-secondary/80 hover:bg-accent dark:hover:bg-accent active:bg-accent/70 transition-colors duration-(--duration-hover)"
