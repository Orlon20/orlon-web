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

export const DEFAULT_THEME: ThemeId = "amoled"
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
if(!theme)theme="amoled";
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
  bg: "#141414",
  side: "#1e1e1e",
  bubble: "#292929",
  line: "#3a3a3a",
  composer: "#1e1e1e",
}
const AMOLED: ThemePalette = {
  bg: "#000000",
  side: "#0b0b0b",
  bubble: "#1c1c1c",
  line: "#2b2b2b",
  composer: "#101010",
}
const MIDNIGHT: ThemePalette = {
  bg: "#0a0f1a",
  side: "#0c1424",
  bubble: "#1d2c47",
  line: "#2c3b57",
  composer: "#111a2a",
}
const NORD: ThemePalette = {
  bg: "#242933",
  side: "#2a303b",
  bubble: "#3d4757",
  line: "#4a5568",
  composer: "#2e3440",
}
const FOREST: ThemePalette = {
  bg: "#0c1310",
  side: "#0f1712",
  bubble: "#22362a",
  line: "#304637",
  composer: "#131d17",
}
const MOCHA: ThemePalette = {
  bg: "#17110e",
  side: "#1b1410",
  bubble: "#372a21",
  line: "#4a3a2e",
  composer: "#211913",
}
const AURORA: ThemePalette = {
  bg: "#070c0f",
  side: "#0a1114",
  bubble: "#132428",
  line: "#1e3a3d",
  composer: "#0c1518",
}
const NEBULA: ThemePalette = {
  bg: "#0a0812",
  side: "#0d0a17",
  bubble: "#1d1730",
  line: "#2c2447",
  composer: "#100c1c",
}
const TIDE: ThemePalette = {
  bg: "#050c12",
  side: "#081119",
  bubble: "#0f2333",
  line: "#17364d",
  composer: "#0a1620",
}
const PAPER: ThemePalette = {
  bg: "#faf7f1",
  side: "#f4efe7",
  bubble: "#ece4d8",
  line: "#d8cbbb",
  composer: "#fffdf9",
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
