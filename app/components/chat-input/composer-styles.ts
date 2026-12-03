/**
 * Shared composer surface. Chat is the reference: every composer uses the
 * same width, radius, border, background, padding and focus treatment.
 */
export const COMPOSER_MAX_WIDTH = "max-w-[760px]"

export const COMPOSER_WELCOME_LAYOUT =
  "flex min-h-0 w-full flex-1 items-center justify-center px-6 pt-[calc(var(--spacing-app-header)+env(safe-area-inset-top))] pb-4 md:flex-none md:pt-0 md:pb-0"

export const COMPOSER_WELCOME_HEADING =
  "max-w-[20rem] text-center text-[clamp(1.375rem,5vw,1.625rem)] leading-[1.25] font-normal tracking-[-0.015em] max-md:in-data-[keyboard=open]:invisible sm:max-w-[30rem] md:mb-7 md:text-[28px] @min-[80rem]/main:max-w-[36rem]"

/**
 * The composer surface.
 *
 * Focus is shown by the border only. It used to add a 3px `--ring` halo and a
 * wider drop shadow, which on a 700px-wide input read as a glowing box rather
 * than a focus cue: the input is the only thing on the page that does that, and
 * at this size the halo is the loudest element in the composition. The border
 * brightening is unambiguous, matches every other field in the app, and keeps
 * the surface quiet while a reply streams.
 */
export const COMPOSER_SURFACE =
  "orlon-composer-surface bg-composer ease-standard focus-within:border-border [box-shadow:var(--composer-shadow)] relative z-10 rounded-3xl border border-border/75 p-0 pt-2 transition-[border-color] duration-(--duration-select) md:min-h-[104px] dark:border-white/[0.08] dark:focus-within:border-white/[0.14]"

export const COMPOSER_TEXTAREA =
  "min-h-11 px-4 pt-2 text-base leading-6 placeholder:text-muted-foreground sm:ps-5"

export const COMPOSER_ACTIONS =
  "w-full items-end justify-between gap-2 px-2.5 pt-2 pb-2.5 md:mt-1 md:px-3"

export const COMPOSER_LEFT_CONTROLS =
  "flex min-w-0 flex-wrap items-center gap-1.5 max-md:[&_button]:min-h-10 max-md:[&_button]:min-w-10"

export const COMPOSER_RIGHT_CONTROLS =
  "flex shrink-0 items-center gap-1 max-md:[&_button]:size-10"

export const COMPOSER_MODEL =
  "max-w-full gap-1.5 px-3 max-md:max-w-[min(10rem,38vw)] md:h-9"

/**
 * The send control. It rests on a quiet semantic surface, keeps a clear
 * primary state only when a send is actually available, and turns into the
 * stop control while work is running.
 */
export const COMPOSER_SEND_BUTTON =
  "size-9 shrink-0 rounded-full border-0 bg-accent text-muted-icon shadow-none transition-[background-color,color,scale,opacity] duration-(--duration-hover) hover:bg-accent active:bg-selected active:scale-95 disabled:pointer-events-none disabled:opacity-55 data-[ready=true]:bg-primary data-[ready=true]:text-primary-foreground data-[ready=true]:hover:scale-[1.03] data-[ready=true]:hover:bg-primary/90 data-[ready=true]:active:scale-95 data-[ready=true]:active:bg-primary/80 data-[generating=true]:bg-primary data-[generating=true]:text-primary-foreground data-[generating=true]:hover:bg-primary/90 data-[generating=true]:active:bg-primary/80 motion-reduce:transition-none"

/** Voice input: the same pill as the other controls, soft destructive tint while listening. */
export const COMPOSER_VOICE_BUTTON =
  "size-9 shrink-0 rounded-full border border-foreground/[0.07] bg-foreground/[0.045] text-foreground/80 shadow-none transition-[background-color,color,scale,opacity] duration-(--duration-hover) hover:bg-foreground/[0.09] hover:text-foreground active:bg-foreground/[0.12] active:scale-95 dark:border-white/[0.07] dark:bg-white/[0.06] dark:hover:bg-white/[0.1] disabled:pointer-events-none disabled:opacity-45 data-[recording=true]:bg-destructive/15 data-[recording=true]:text-destructive data-[recording=true]:hover:bg-destructive/20 data-[recording=true]:active:bg-destructive/25 dark:data-[recording=true]:bg-destructive/15 dark:data-[recording=true]:border-destructive/25 motion-reduce:transition-none"

export const COMPOSER_ICON_CLASS = "size-4"

/** The exact spacing shared by all three composer docks. */
export const COMPOSER_DOCK_GAP_MOBILE = "mb-2"
export const COMPOSER_DOCK_GAP_DESKTOP = "md:mt-3"

/**
 * One row on desktop while the message fits on a line, the way ChatGPT's
 * composer rests: [+] [input] [model] [search] [mic, send]. The actions row
 * and the left controls become `contents` so each control is placed in the
 * grid directly; phones keep the two-row layout.
 */
export const COMPOSER_COMPACT =
  "md:grid md:min-h-0 md:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] md:items-center md:gap-x-1 md:rounded-[28px] md:px-2 md:py-2"

export const COMPOSER_COMPACT_TEXTAREA =
  "md:col-start-2 md:row-start-1 md:min-h-10 md:px-2 md:py-2 md:ps-2"

export const COMPOSER_COMPACT_LEFT =
  "md:contents md:[&>*]:row-start-1 md:[&>*:nth-child(1)]:col-start-1 md:[&>*:nth-child(2)]:col-start-3 md:[&>*:nth-child(3)]:col-start-4"
