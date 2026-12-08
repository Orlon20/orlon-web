export const DEVICE_PREFS_COOKIE = "orlon_device_prefs"

/**
 * Compact UI preferences mirrored to a cookie so server rendering and initial
 * client hydration already match the browser's localStorage (no default-Oru or
 * toggle flicker on load). Large free-text fields stay in localStorage only.
 */
export const DEVICE_PREFS_KEYS = [
  "enter-to-send",
  "theme-motion",
  "attach-long-pastes",
  "oru-companion",
  "stage-grid",
  "text-size",
  "reduce-motion",
  "instructions-enabled",
  "oru-placement",
  "oru-motion",
  "oru-size",
  "oru-accessory",
  "oru-tint",
] as const

export type DeviceCookieKey = (typeof DEVICE_PREFS_KEYS)[number]

const KEY_SET = new Set<string>(DEVICE_PREFS_KEYS)

export function isCookieMirroredPref(key: string): key is DeviceCookieKey {
  return KEY_SET.has(key)
}

export function parseDevicePrefsCookie(
  raw: string | undefined
): Record<string, string> {
  if (!raw) return {}
  try {
    const decoded = decodeURIComponent(raw)
    const parsed = JSON.parse(decoded) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {}
    }
    const result: Record<string, string> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (
        KEY_SET.has(key) &&
        typeof value === "string" &&
        value.length > 0 &&
        value.length <= 32
      ) {
        result[key] = value
      }
    }
    return result
  } catch {
    return {}
  }
}

export function syncDevicePrefsCookie(
  overrideKey?: DeviceCookieKey,
  overrideValue?: string
) {
  if (typeof window === "undefined" || typeof document === "undefined") return
  try {
    const map: Record<string, string> = {}
    for (const key of DEVICE_PREFS_KEYS) {
      const value =
        key === overrideKey
          ? overrideValue
          : window.localStorage.getItem(`orlon:${key}`)
      if (typeof value === "string" && value.length > 0 && value.length <= 32) {
        map[key] = value
      }
    }
    const encoded = encodeURIComponent(JSON.stringify(map))
    const secure = window.location.protocol === "https:" ? "; Secure" : ""
    document.cookie = `${DEVICE_PREFS_COOKIE}=${encoded}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
  } catch {
    // Ignore storage / cookie errors in restricted contexts.
  }
}

/**
 * Inline cookie-seed snippet: mirrors `orlon_device_prefs` from localStorage
 * before first paint. When localStorage already holds custom Oru settings that
 * weren't in the SSR cookie yet, temporarily marks `data-oru-pending="1"`
 * until client hydration commits so the default mascot never flashes.
 */
export function devicePrefsSeedScript(): string {
  const keys = JSON.stringify(DEVICE_PREFS_KEYS)
  return `(function(){try{
var root=document.documentElement,keys=${keys};
var map={},hasAny=false,hasOru=false;
for(var i=0;i<keys.length;i++){
var k=keys[i],v=localStorage.getItem("orlon:"+k);
if(v&&v.length<=32){map[k]=v;hasAny=true;if(k.indexOf("oru-")===0)hasOru=true;}
}
var hasCookie=document.cookie.indexOf("${DEVICE_PREFS_COOKIE}=")!==-1;
if(!hasCookie&&hasOru){root.dataset.oruPending="1";}
if(hasAny){
var sec=location.protocol==="https:"?"; Secure":"";
document.cookie="${DEVICE_PREFS_COOKIE}="+encodeURIComponent(JSON.stringify(map))+"; Path=/; Max-Age=31536000; SameSite=Lax"+sec;
}
}catch(e){}})()`
}
