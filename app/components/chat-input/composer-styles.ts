/**
 * Shared composer surface. Chat is the reference: every composer uses the
 * same width, radius, border, background, padding and focus treatment.
 */
export const COMPOSER_MAX_WIDTH = "max-w-[760px]"

export const COMPOSER_WELCOME_LAYOUT =
  "flex min-h-0 w-full flex-1 items-center justify-center px-4 pt-[calc(var(--spacing-app-header)+env(safe-area-inset-top))] pb-4 sm:px-6 md:flex-none md:pt-0 md:pb-0"

export const COMPOSER_WELCOME_HEADING =
  "max-w-full text-center text-[clamp(1.25rem,4.8vw,1.5rem)] leading-[1.2] font-medium tracking-[-0.022em] text-balance text-foreground max-md:mb-2 max-md:in-data-[keyboard=open]:invisible sm:max-w-[35rem] sm:text-[24px] md:mb-5 md:text-[27px] md:leading-[1.18] md:tracking-[-0.025em] @min-[80rem]/main:max-w-[38rem]"

/**
 * The composer surface.
 */
export const COMPOSER_SURFACE =
  "bg-composer ease-standard relative z-10 rounded-[26px] border border-black/[0.08] p-0 pt-2 transition-[border-color,box-shadow,background-color] duration-(--duration-select) shadow-[inset_0_1px_0_rgb(255_255_255/0.55),0_4px_20px_-6px_rgb(0_0_0/0.08)] focus-within:border-ring/70 focus-within:shadow-[inset_0_1px_0_rgb(255_255_255/0.75),0_16px_38px_-14px_rgb(0_0_0/0.16)] dark:border-white/[0.11] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_18px_46px_-18px_rgb(0_0_0/0.78)] dark:focus-within:border-white/[0.24] dark:focus-within:shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_22px_54px_-16px_rgb(0_0_0/0.88),0_0_0_1px_rgb(255_255_255/0.06)]"

export const COMPOSER_TEXTAREA =
  "min-h-11 px-4 pt-2 text-base leading-6 placeholder:text-muted-foreground sm:ps-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"

export const COMPOSER_ACTIONS =
  "w-full items-end justify-between gap-2 px-2.5 pt-2 pb-2.5 md:mt-1 md:px-3"

export const COMPOSER_LEFT_CONTROLS =
  "flex min-w-0 flex-wrap items-center gap-1"

export const COMPOSER_RIGHT_CONTROLS =
  "flex shrink-0 items-center gap-1"

export const COMPOSER_MODEL =
  "max-w-full gap-1.5 px-3 max-md:max-w-[min(10rem,38vw)] md:h-9"

/**
 * The send control. It rests on a quiet semantic surface, keeps a clear
 * primary state only when a send is actually available, and turns into the
 * stop control while work is running.
 */
export const COMPOSER_SEND_BUTTON =
  "size-9 shrink-0 rounded-full border border-black/[0.06] bg-(--chip) text-muted-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] transition-[background-color,color,transform,box-shadow,border-color] duration-(--duration-hover) active:scale-[0.94] disabled:pointer-events-none disabled:opacity-65 md:size-10 dark:border-white/[0.09] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] data-[ready=true]:border-transparent data-[ready=true]:bg-primary data-[ready=true]:text-primary-foreground data-[ready=true]:shadow-[0_2px_12px_-2px_rgb(255_255_255/0.3)] data-[ready=true]:hover:bg-primary/90 data-[ready=true]:active:bg-primary/80 data-[generating=true]:border-transparent data-[generating=true]:bg-primary data-[generating=true]:text-primary-foreground data-[generating=true]:hover:bg-primary/90 data-[generating=true]:active:bg-primary/80"

/** Voice input rests quietly beside Send and highlights an active recording. */
export const COMPOSER_VOICE_BUTTON =
  "size-9 shrink-0 rounded-full bg-transparent text-foreground/70 shadow-none transition-[background-color,color,transform] duration-(--duration-hover) hover:bg-(--chip-hover) hover:text-foreground active:scale-[0.94] active:bg-(--chip-active) disabled:pointer-events-none disabled:opacity-45 md:size-10 data-[recording=true]:bg-destructive/15 data-[recording=true]:text-destructive data-[recording=true]:hover:bg-destructive/20 data-[recording=true]:active:bg-destructive/25"

export const COMPOSER_ICON_CLASS = "size-4"

/** The exact spacing shared by all three composer docks. */
export const COMPOSER_DOCK_GAP_MOBILE = "mb-2"
export const COMPOSER_DOCK_GAP_DESKTOP = "md:mt-4"

/**
 * The empty optional tool column takes no space. Control wrappers keep hidden
 * file inputs and menu portals out of the grid's placement rules.
 */
export const COMPOSER_COMPACT =
  "grid grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] items-center rounded-[1.75rem] p-1.5 md:p-2"

export const COMPOSER_COMPACT_TEXTAREA =
  "col-start-2 row-start-1 min-w-0 min-h-9 px-2.5 py-1.5 placeholder:truncate md:px-4"

export const COMPOSER_COMPACT_LEFT =
  "contents [&>*]:row-start-1"

// Phones give the prompt the room: the pill keeps the logo and its menu but
// drops the model name and chevron until the composer is tablet-width.
export const COMPOSER_COMPACT_MODEL =
  "max-w-[10rem] @max-[26rem]/composer:w-9 @max-[26rem]/composer:justify-center @max-[26rem]/composer:px-0 @max-[26rem]/composer:[&>div]:justify-center @max-[26rem]/composer:[&>div>span]:sr-only @max-[26rem]/composer:[&>svg:last-child]:hidden"
