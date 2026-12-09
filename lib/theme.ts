/**
 * The theme catalog. Ids are also the class next-themes puts on <html>; the
 * existing "light" and "dark" keep their ids so saved choices still work,
 * but they are shown as Porcelain and Graphite.
 */
export const THEME_IDS = [
  "system",
  "light",
  "dark",
  "amoled",
  "midnight",
  "nord",
  "forest",
  "mocha",
  "paper",
  "aurora",
  "nebula",
  "tide",
  "christmas",
] as const

export type ThemeId = (typeof THEME_IDS)[number]
export type ThemeKind = "system" | "light" | "dark"

export const ACCENT_IDS = [
  "neutral",
  "blue",
  "purple",
  "green",
  "cyan",
  "amber",
  "rose",
] as const

export type AccentId = (typeof ACCENT_IDS)[number]

export type ThemePalette = {
  bg: string
  side: string
  bubble: string
  line: string
  composer: string
}

export type ThemeOption = {
  id: ThemeId
  name: string
  /** Shown with a small "animated" mark in the picker. */
  animated?: boolean
  hint: string
  kind: ThemeKind
  palette: ThemePalette
}

export const DEFAULT_THEME: ThemeId = "dark"
export const DEFAULT_ACCENT: AccentId = "neutral"
export const THEME_STORAGE_KEY = "theme"
export const ACCENT_STORAGE_KEY = "orlon-accent"

/**
 * next-themes stores a signed-in person's theme per account, so a different
 * account on the same device never inherits it. Guests keep the shared key.
 */
export function getThemeStorageKey(
  userId?: string | null,
  anonymous?: boolean | null
): string {
  return userId && !anonymous ? `orlon-theme:${userId}` : THEME_STORAGE_KEY
}

/**
 * Signed-in choices live on the server too. Seed this device's key before
 * next-themes runs so a change made on another device wins the first paint,
 * even if this browser still has the previous theme stored.
 */
export function themeSeedScript(storageKey: string, theme: ThemeId): string {
  return `(function(){try{localStorage.setItem(${JSON.stringify(
    storageKey
  )},${JSON.stringify(theme)})}catch(e){}})()`
}

/**
 * Reading pages are served from a shared cache, so they cannot be rendered
 * with one person's appearance. This script runs before the first paint and
 * applies whatever appearance this device last chose — the guest key, an
 * older "orlon-theme" key, a signed-in account's per-account key, and the
 * accent — so a legal page still looks like the rest of Orlon for its reader
 * without making the HTML personal.
 */
export function publicAppearanceScript(): string {
  return `(function(){try{
var themes=${JSON.stringify(THEME_IDS.filter((id) => id !== "system"))};
var accents=${JSON.stringify(ACCENT_IDS)};
var root=document.documentElement;
var valid=function(value){return themes.indexOf(value)>=0?value:null};
var read=function(key){try{return localStorage.getItem(key)}catch(e){return null}};
var theme=read("theme")||read("orlon-theme");
if(theme!=="system"&&!valid(theme)){
  theme=null;
  try{
    for(var i=0;i<localStorage.length;i++){
      var key=localStorage.key(i);
      if(key&&key.indexOf("orlon-theme:")===0){var found=valid(read(key));if(found){theme=found;break}}
    }
  }catch(e){}
}
if(!theme)theme="dark";
else if(theme==="system")theme=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
if(valid(theme)){root.classList.remove.apply(root.classList,themes);root.classList.add(theme)}
var accent=read("orlon-accent");
if(accents.indexOf(accent)<0){
  try{accent=JSON.parse(read("user-preferences")||"{}").accent}catch(e){}
}
if(accents.indexOf(accent)>=0)root.dataset.accent=accent;
}catch(e){}})()`
}

const PORCELAIN: ThemePalette = {
  bg: "#ffffff",
  side: "#f7f7f8",
  bubble: "#efeff1",
  line: "#d9d9de",
  composer: "#ffffff",
}
const GRAPHITE: ThemePalette = {
  bg: "#121214",
  side: "#0C0C0D",
  bubble: "#1E1E21",
  line: "#2A2A2E",
  composer: "#19191B",
}
const AMOLED: ThemePalette = {
  bg: "#000000",
  side: "#000000",
  bubble: "#1a1a20",
  line: "#24242b",
  composer: "#08080a",
}
const MIDNIGHT: ThemePalette = {
  bg: "#070b13",
  side: "#04070d",
  bubble: "#182338",
  line: "#202d45",
  composer: "#0a0f1a",
}
const NORD: ThemePalette = {
  bg: "#1a1f28",
  side: "#141820",
  bubble: "#2c3545",
  line: "#384356",
  composer: "#1e2430",
}
const FOREST: ThemePalette = {
  bg: "#080e0b",
  side: "#050907",
  bubble: "#1a2820",
  line: "#223429",
  composer: "#0c130f",
}
const MOCHA: ThemePalette = {
  bg: "#100c0a",
  side: "#0b0806",
  bubble: "#251d18",
  line: "#332821",
  composer: "#14100d",
}
const AURORA: ThemePalette = {
  bg: "#05090b",
  side: "#030608",
  bubble: "#142126",
  line: "#1d2f36",
  composer: "#090e11",
}
const NEBULA: ThemePalette = {
  bg: "#06050b",
  side: "#040308",
  bubble: "#181428",
  line: "#251f3b",
  composer: "#0a0811",
}
const TIDE: ThemePalette = {
  bg: "#04080d",
  side: "#03060a",
  bubble: "#14202e",
  line: "#1e3044",
  composer: "#080e16",
}
const PAPER: ThemePalette = {
  bg: "#faf7f1",
  side: "#f4efe7",
  bubble: "#ece4d8",
  line: "#d8cbbb",
  composer: "#fffdf9",
}
const CHRISTMAS: ThemePalette = {
  bg: "#060d09",
  side: "#040906",
  bubble: "#192b20",
  line: "#2b4535",
  composer: "#0a150f",
}

export const THEMES: readonly ThemeOption[] = [
  {
    id: "system",
    name: "System",
    hint: "Follows your device",
    kind: "system",
    palette: PORCELAIN,
  },
  {
    id: "light",
    name: "Porcelain",
    hint: "Clean white and quiet gray",
    kind: "light",
    palette: PORCELAIN,
  },
  {
    id: "paper",
    name: "Paper",
    hint: "Warm and easy to read",
    kind: "light",
    palette: PAPER,
  },
  {
    id: "dark",
    name: "Graphite",
    hint: "Neutral and calm",
    kind: "dark",
    palette: GRAPHITE,
  },
  {
    id: "amoled",
    name: "AMOLED",
    hint: "True black",
    kind: "dark",
    palette: AMOLED,
  },
  {
    id: "midnight",
    name: "Midnight",
    hint: "Deep navy",
    kind: "dark",
    palette: MIDNIGHT,
  },
  {
    id: "nord",
    name: "Nord",
    hint: "Arctic blue-gray",
    kind: "dark",
    palette: NORD,
  },
  {
    id: "forest",
    name: "Forest",
    hint: "Understated green",
    kind: "dark",
    palette: FOREST,
  },
  {
    id: "mocha",
    name: "Mocha",
    hint: "Warm and muted",
    kind: "dark",
    palette: MOCHA,
  },
  {
    id: "aurora",
    name: "Aurora",
    hint: "Slow light over a cold sky",
    kind: "dark",
    palette: AURORA,
    animated: true,
  },
  {
    id: "nebula",
    name: "Nebula",
    hint: "Violet drift, very slow",
    kind: "dark",
    palette: NEBULA,
    animated: true,
  },
  {
    id: "tide",
    name: "Tide",
    hint: "Deep water, gently moving",
    kind: "dark",
    palette: TIDE,
    animated: true,
  },
  {
    id: "christmas",
    name: "Christmas",
    hint: "Pine, crimson & snowfall",
    kind: "dark",
    palette: CHRISTMAS,
    animated: true,
  },
]

export const ACCENTS: readonly {
  id: AccentId
  name: string
  color: string
  hint: string
}[] = [
  { id: "neutral", name: "Neutral", color: "#8a8a8a", hint: "No tint" },
  { id: "blue", name: "Blue", color: "#5b7fc7", hint: "Blue" },
  { id: "purple", name: "Purple", color: "#8a6cc9", hint: "Purple" },
  { id: "green", name: "Green", color: "#4e9a6b", hint: "Green" },
  { id: "cyan", name: "Cyan", color: "#4a9aa8", hint: "Cyan" },
  { id: "amber", name: "Amber", color: "#b8862e", hint: "Amber" },
  { id: "rose", name: "Rose", color: "#b85c78", hint: "Rose" },
]

export const isThemeId = (value: unknown): value is ThemeId =>
  typeof value === "string" && (THEME_IDS as readonly string[]).includes(value)

export const isAccentId = (value: unknown): value is AccentId =>
  typeof value === "string" && (ACCENT_IDS as readonly string[]).includes(value)

/** Used by canvases and third-party widgets that only know light or dark. */
export const isLightTheme = (value: string | null | undefined) =>
  value === "light" || value === "paper"

export function getStoredAccent(): AccentId {
  if (typeof window === "undefined") return DEFAULT_ACCENT
  try {
    const stored = localStorage.getItem(ACCENT_STORAGE_KEY)
    return isAccentId(stored) ? stored : DEFAULT_ACCENT
  } catch {
    return DEFAULT_ACCENT
  }
}

/** Apply the accent where selected states and focus rings read it. */
export function applyAccent(accent: AccentId) {
  if (typeof document === "undefined") return
  document.documentElement.dataset.accent = accent
  try {
    localStorage.setItem(ACCENT_STORAGE_KEY, accent)
  } catch {
    // Private mode or storage full: this page still has the attribute.
  }
}

let transitionFrame: number | null = null

/** Suppresses per-element transitions for one paint so theme swaps feel instant. */
export function beginThemeTransition() {
  if (typeof window === "undefined") return
  const root = document.documentElement
  root.classList.add("theme-changing")
  if (transitionFrame !== null) window.cancelAnimationFrame(transitionFrame)
  transitionFrame = window.requestAnimationFrame(() => {
    transitionFrame = window.requestAnimationFrame(() => {
      root.classList.remove("theme-changing")
      transitionFrame = null
    })
  })
}
