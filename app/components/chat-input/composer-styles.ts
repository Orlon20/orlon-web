/**
 * Shared composer surface. Chat is the reference: every composer uses the
 * same width, radius, border, background, padding and focus treatment.
 */
export const COMPOSER_MAX_WIDTH = "max-w-[760px]"

export const COMPOSER_WELCOME_LAYOUT =
  "flex min-h-0 w-full flex-1 items-center justify-center px-4 pt-[calc(var(--spacing-app-header)+env(safe-area-inset-top))] pb-4 sm:px-6 md:flex-none md:pt-0 md:pb-0"

export const COMPOSER_WELCOME_HEADING =
  "max-w-full text-center text-[clamp(1.3125rem,4.8vw,1.625rem)] leading-[1.2] font-medium tracking-[-0.024em] text-balance text-foreground max-md:mb-2 max-md:in-data-[keyboard=open]:invisible sm:max-w-[36rem] sm:text-[28px] md:mb-7 md:text-[34px] md:leading-[1.15] md:tracking-[-0.03em] @min-[80rem]/main:max-w-[40rem] @min-[80rem]/main:text-[36px]"

/**
 * The composer surface — soft Material tonal elevation with subtle focus lift.
 */
export const COMPOSER_SURFACE =
  "bg-composer ease-standard relative z-10 rounded-[28px] border border-black/[0.05] p-0 pt-2 transition-[border-color,box-shadow,background-color] duration-(--duration-select) shadow-[0_2px_14px_-4px_rgb(0_0_0/0.06)] focus-within:border-black/[0.12] focus-within:shadow-[0_12px_32px_-12px_rgb(0_0_0/0.14)] dark:border-white/[0.07] dark:shadow-[0_6px_28px_-10px_rgb(0_0_0/0.55)] dark:focus-within:border-white/[0.16] dark:focus-within:shadow-[0_16px_42px_-14px_rgb(0_0_0/0.78)]"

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
  "size-9 shrink-0 rounded-full border-0 bg-(--chip) text-muted-foreground transition-[background-color,color,transform] duration-(--duration-hover) active:scale-[0.94] disabled:pointer-events-none disabled:opacity-55 md:size-10 data-[ready=true]:bg-primary data-[ready=true]:text-primary-foreground data-[ready=true]:hover:bg-primary/90 data-[ready=true]:active:bg-primary/80 data-[generating=true]:bg-primary data-[generating=true]:text-primary-foreground data-[generating=true]:hover:bg-primary/90 data-[generating=true]:active:bg-primary/80"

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
