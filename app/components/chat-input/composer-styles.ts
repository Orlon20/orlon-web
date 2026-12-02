/**
 * Shared composer surface. Chat is the reference: every composer uses the
 * same width, radius, border, background, padding and focus treatment.
 */
export const COMPOSER_MAX_WIDTH = "max-w-[760px]"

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
  "bg-composer ease-standard focus-within:border-ring/55 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_4px_24px_-6px_rgba(0,0,0,0.65)] relative z-10 rounded-3xl border border-input/85 p-0 pt-1 shadow-xs transition-[border-color] duration-(--duration-select) md:min-h-[104px]"

export const COMPOSER_TEXTAREA =
  "min-h-[44px] pl-4 pt-3 text-base leading-[1.3] placeholder:text-muted-foreground sm:text-base md:text-base"

export const COMPOSER_ACTIONS =
  "mt-2 w-full justify-between gap-2 p-2 md:mt-1 md:px-2 md:py-1.5"

/**
 * The send control. It rests on a quiet semantic surface, keeps a clear
 * primary state only when a send is actually available, and turns into the
 * stop control while work is running.
 */
export const COMPOSER_SEND_BUTTON =
  "size-9 shrink-0 rounded-full border-0 bg-accent text-muted-foreground shadow-none transition-[background-color,color,box-shadow,scale,opacity] duration-(--duration-hover) hover:bg-accent active:bg-accent/80 active:scale-95 disabled:pointer-events-none disabled:opacity-100 data-[ready=true]:bg-primary data-[ready=true]:text-primary-foreground data-[ready=true]:shadow-xs data-[ready=true]:hover:scale-[1.04] data-[ready=true]:hover:bg-primary/90 data-[ready=true]:active:scale-95 data-[ready=true]:active:bg-primary/80 data-[generating=true]:bg-primary data-[generating=true]:text-primary-foreground data-[generating=true]:shadow-xs data-[generating=true]:hover:bg-primary/90 data-[generating=true]:active:bg-primary/80 motion-reduce:transition-none"

/** Voice input: quiet at rest, soft destructive tint while listening. */
export const COMPOSER_VOICE_BUTTON =
  "size-9 shrink-0 rounded-full bg-transparent text-muted-icon shadow-none transition-[background-color,color,scale,opacity] duration-(--duration-hover) hover:bg-accent/60 hover:text-foreground active:bg-accent/80 active:scale-95 disabled:pointer-events-none disabled:opacity-100 data-[recording=true]:bg-destructive/15 data-[recording=true]:text-destructive data-[recording=true]:hover:bg-destructive/20 data-[recording=true]:active:bg-destructive/25 motion-reduce:transition-none"

export const COMPOSER_ICON_CLASS = "size-4"

/** The exact spacing shared by all three composer docks. */
export const COMPOSER_DOCK_GAP_MOBILE = "mb-2"
export const COMPOSER_DOCK_GAP_DESKTOP = "md:mt-3"
