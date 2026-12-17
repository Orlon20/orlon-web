import { execFile } from "node:child_process"
import { writeFileSync, unlinkSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"
import type { ScreenObservation, UiElementBox } from "../shared/types"

const execFileAsync = promisify(execFile)

async function hasCommand(cmd: string): Promise<boolean> {
  const finder = process.platform === "win32" ? "where" : "which"
  try {
    await execFileAsync(finder, [cmd], { timeout: 2000 })
    return true
  } catch {
    return false
  }
}

export async function probePerceptionTools(): Promise<{
  ocrAvailable: boolean
  atspiAvailable: boolean
}> {
  const ocrAvailable = await hasCommand("tesseract")
  let atspiAvailable = false
  if (process.platform === "linux") {
    try {
      await execFileAsync("python3", ["-c", "import pyatspi"], { timeout: 2000 })
      atspiAvailable = true
    } catch {
      atspiAvailable = false
    }
  }
  return { ocrAvailable, atspiAvailable }
}

/**
 * Parses `tesseract image.png stdout tsv` into grouped clickable text lines
 * with screen-space bounding boxes.
 */
export function parseTesseractTsv(
  tsv: string,
  scaleX = 1,
  scaleY = 1,
  startId = 1
): UiElementBox[] {
  const lines = tsv.split(/\r?\n/)
  if (lines.length < 2) return []

  type LineBucket = {
    words: string[]
    left: number
    top: number
    right: number
    bottom: number
  }
  const buckets = new Map<string, LineBucket>()

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split("\t")
    if (cols.length < 12) continue
    const conf = Number(cols[10])
    const text = cols[11]?.trim()
    if (!text || !Number.isFinite(conf) || conf < 45) continue

    const left = Number(cols[6])
    const top = Number(cols[7])
    const width = Number(cols[8])
    const height = Number(cols[9])
    if (width <= 0 || height <= 0) continue

    const key = `${cols[1]}-${cols[2]}-${cols[3]}-${cols[4]}`
    const existing = buckets.get(key)
    if (!existing) {
      buckets.set(key, {
        words: [text],
        left,
        top,
        right: left + width,
        bottom: top + height,
      })
    } else {
      existing.words.push(text)
      existing.left = Math.min(existing.left, left)
      existing.top = Math.min(existing.top, top)
      existing.right = Math.max(existing.right, left + width)
      existing.bottom = Math.max(existing.bottom, top + height)
    }
  }

  const out: UiElementBox[] = []
  let id = startId
  for (const bucket of buckets.values()) {
    const label = bucket.words.join(" ").trim()
    if (!label || label.length > 100) continue
    const x = Math.round(bucket.left * scaleX)
    const y = Math.round(bucket.top * scaleY)
    const width = Math.max(12, Math.round((bucket.right - bucket.left) * scaleX))
    const height = Math.max(12, Math.round((bucket.bottom - bucket.top) * scaleY))
    out.push({
      id: id++,
      source: "ocr",
      role: "text",
      name: label,
      x,
      y,
      width,
      height,
      centerX: Math.round(x + width / 2),
      centerY: Math.round(y + height / 2),
    })
    if (out.length >= 90) break
  }
  return out
}

const LINUX_ATSPI_SCRIPT = `
import json, sys
try:
    import pyatspi
except Exception:
    print(json.dumps({"active": "", "windows": [], "elements": []}))
    sys.exit(0)

desktop = pyatspi.Registry.getDesktop(0)
active_title = ""
windows = []
elements = []

ROLES = {
    "push button", "toggle button", "menu item", "check box", "radio button",
    "text", "entry", "password text", "combo box", "page tab", "link",
    "list item", "icon", "slider", "spin button"
}

def walk(node, depth=0):
    if depth > 7 or len(elements) >= 80:
        return
    try:
        role = node.getRoleName()
        name = (node.name or "").strip()
        if role in ROLES and name:
            comp = node.queryComponent()
            ext = comp.getExtents(pyatspi.DESKTOP_COORDS)
            if ext.width > 4 and ext.height > 4 and ext.x >= 0 and ext.y >= 0:
                elements.append({
                    "role": role,
                    "name": name[:80],
                    "x": int(ext.x),
                    "y": int(ext.y),
                    "width": int(ext.width),
                    "height": int(ext.height),
                })
    except Exception:
        pass
    try:
        count = min(node.childCount, 40)
        for i in range(count):
            walk(node.getChildAtIndex(i), depth + 1)
    except Exception:
        pass

for app in desktop:
    if not app:
        continue
    try:
        app_name = app.name or ""
        if "oru-skydive" in app_name.lower() or "oru skydive" in app_name.lower():
            continue
        for i in range(min(app.childCount, 8)):
            win = app.getChildAtIndex(i)
            if not win:
                continue
            title = (win.name or "").strip()
            if title:
                windows.append(f"{app_name}: {title}" if app_name else title)
            states = win.getState()
            if states.contains(pyatspi.STATE_ACTIVE):
                active_title = f"{app_name}: {title}" if app_name else title
                walk(win, 0)
    except Exception:
        continue

print(json.dumps({"active": active_title, "windows": windows[:15], "elements": elements}))
`

async function inspectLinuxDesktop(): Promise<{
  activeWindow: string
  openWindows: string[]
  elements: UiElementBox[]
  notes: string[]
}> {
  const notes: string[] = []
  let activeWindow = ""
  let openWindows: string[] = []
  const elements: UiElementBox[] = []

  // 1. Try AT-SPI2 first (works on GNOME/KDE/Wayland & X11 when pyatspi is present)
  try {
    const { stdout } = await execFileAsync("python3", ["-c", LINUX_ATSPI_SCRIPT], {
      timeout: 3500,
      maxBuffer: 2 * 1024 * 1024,
    })
    const parsed = JSON.parse(stdout) as {
      active?: string
      windows?: string[]
      elements?: Array<{
        role: string
        name: string
        x: number
        y: number
        width: number
        height: number
      }>
    }
    if (parsed.active) activeWindow = parsed.active
    if (Array.isArray(parsed.windows)) openWindows = parsed.windows
    if (Array.isArray(parsed.elements)) {
      parsed.elements.forEach((el, idx) => {
        elements.push({
          id: idx + 1,
          source: "atspi",
          role: el.role,
          name: el.name,
          x: el.x,
          y: el.y,
          width: el.width,
          height: el.height,
          centerX: Math.round(el.x + el.width / 2),
          centerY: Math.round(el.y + el.height / 2),
        })
      })
    }
  } catch {
    notes.push("AT-SPI2 accessibility tree unavailable.")
  }

  // 2. Fallback active window detection on X11 / XWayland via xdotool
  if (!activeWindow) {
    try {
      const { stdout } = await execFileAsync("xdotool", ["getactivewindow", "getwindowname"], {
        timeout: 1500,
      })
      activeWindow = stdout.trim()
    } catch {
      // Wayland compositors without XWayland active window
    }
  }

  // 3. Hyprland / Sway fallback if running under tiling Wayland compositor
  if (!activeWindow) {
    try {
      const { stdout } = await execFileAsync("hyprctl", ["activewindow", "-j"], {
        timeout: 1500,
      })
      const parsed = JSON.parse(stdout) as { class?: string; title?: string }
      if (parsed.title || parsed.class) {
        activeWindow = [parsed.class, parsed.title].filter(Boolean).join(": ")
      }
    } catch {
      // Not Hyprland
    }
  }

  return { activeWindow, openWindows, elements, notes }
}

async function inspectMacDesktop(): Promise<{
  activeWindow: string
  openWindows: string[]
  elements: UiElementBox[]
  notes: string[]
}> {
  try {
    const { stdout } = await execFileAsync(
      "osascript",
      [
        "-e",
        'tell application "System Events" to get {name, title of front window} of first application process whose frontmost is true',
      ],
      { timeout: 2000 }
    )
    return {
      activeWindow: stdout.trim(),
      openWindows: [],
      elements: [],
      notes: [],
    }
  } catch {
    return { activeWindow: "", openWindows: [], elements: [], notes: [] }
  }
}

async function inspectWindowsDesktop(): Promise<{
  activeWindow: string
  openWindows: string[]
  elements: UiElementBox[]
  notes: string[]
}> {
  try {
    const ps =
      'Get-Process | Where-Object {$_.MainWindowTitle -ne ""} | Select-Object -First 12 -ExpandProperty MainWindowTitle'
    const { stdout } = await execFileAsync("powershell", ["-NoProfile", "-Command", ps], {
      timeout: 2500,
    })
    const wins = stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
    return {
      activeWindow: wins[0] ?? "",
      openWindows: wins,
      elements: [],
      notes: [],
    }
  } catch {
    return { activeWindow: "", openWindows: [], elements: [], notes: [] }
  }
}

async function runOcrOnPng(
  pngBuffer: Buffer,
  captureWidth: number,
  captureHeight: number,
  displayWidth: number,
  displayHeight: number,
  startId: number
): Promise<UiElementBox[]> {
  if (!(await hasCommand("tesseract"))) return []
  const tmpPath = path.join(
    os.tmpdir(),
    `oru-frame-${process.pid}-${Date.now()}.png`
  )
  try {
    writeFileSync(tmpPath, pngBuffer)
    const { stdout } = await execFileAsync(
      "tesseract",
      [tmpPath, "stdout", "--psm", "11", "tsv"],
      { timeout: 6000, maxBuffer: 4 * 1024 * 1024 }
    )
    const scaleX = captureWidth > 0 ? displayWidth / captureWidth : 1
    const scaleY = captureHeight > 0 ? displayHeight / captureHeight : 1
    return parseTesseractTsv(stdout, scaleX, scaleY, startId)
  } catch {
    return []
  } finally {
    try {
      unlinkSync(tmpPath)
    } catch {
      // ignore cleanup error
    }
  }
}

export async function captureScreenObservation(opts: {
  includeFullScreenshot?: boolean
}): Promise<ScreenObservation> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { clipboard, desktopCapturer, screen } = require("electron") as typeof import("electron")

  const display = screen.getPrimaryDisplay()
  const { width: displayWidth, height: displayHeight } = display.size
  const scaleFactor = display.scaleFactor || 1
  const cursor = screen.getCursorScreenPoint()
  const clipboardPreview = (clipboard.readText() || "").trim().slice(0, 220)

  const notes: string[] = []
  let activeWindow = ""
  let openWindows: string[] = []
  let elements: UiElementBox[] = []

  if (process.platform === "linux") {
    const linux = await inspectLinuxDesktop()
    activeWindow = linux.activeWindow
    openWindows = linux.openWindows
    elements = linux.elements
    notes.push(...linux.notes)
  } else if (process.platform === "darwin") {
    const mac = await inspectMacDesktop()
    activeWindow = mac.activeWindow
    openWindows = mac.openWindows
    elements = mac.elements
    notes.push(...mac.notes)
  } else if (process.platform === "win32") {
    const win = await inspectWindowsDesktop()
    activeWindow = win.activeWindow
    openWindows = win.openWindows
    elements = win.elements
    notes.push(...win.notes)
  }

  let screenshotDataUrl: string | undefined
  let thumbnailDataUrl: string | undefined

  try {
    const captureW = Math.min(displayWidth, 1280)
    const captureH = Math.round((displayHeight / Math.max(1, displayWidth)) * captureW)
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: { width: captureW, height: captureH },
    })
    const primary = sources[0]
    if (primary && !primary.thumbnail.isEmpty()) {
      const thumbImg = primary.thumbnail
      const thumbSize = thumbImg.getSize()

      // Lightweight preview for the HUD pill
      const small = thumbImg.resize({ width: 360 })
      thumbnailDataUrl = `data:image/jpeg;base64,${small.toJPEG(70).toString("base64")}`

      if (opts.includeFullScreenshot) {
        screenshotDataUrl = `data:image/jpeg;base64,${thumbImg.toJPEG(78).toString("base64")}`
      }

      // If AT-SPI returned few elements, enrich with OCR bounding boxes so DeepSeek can see labels!
      if (elements.length < 10) {
        const ocrEls = await runOcrOnPng(
          thumbImg.toPNG(),
          thumbSize.width,
          thumbSize.height,
          displayWidth,
          displayHeight,
          elements.length + 1
        )
        if (ocrEls.length > 0) {
          elements = [...elements, ...ocrEls]
        }
      }
    } else {
      notes.push(
        "Screen capture thumbnail was empty (on Wayland, grant screen-sharing portal permission if prompted)."
      )
    }
  } catch (err) {
    notes.push(
      `Screen capture warning: ${err instanceof Error ? err.message : String(err)}`
    )
  }

  return {
    capturedAt: Date.now(),
    displayWidth,
    displayHeight,
    scaleFactor,
    cursorX: cursor.x,
    cursorY: cursor.y,
    activeWindow: activeWindow || "Unknown active window",
    openWindows,
    clipboardPreview,
    elements,
    screenshotDataUrl,
    thumbnailDataUrl,
    perceptionNotes: notes,
  }
}

export function formatObservationForDeepSeek(obs: ScreenObservation): string {
  const lines: string[] = [
    `Screen: ${obs.displayWidth}x${obs.displayHeight} (scale ${obs.scaleFactor}x)`,
    `Cursor: (${obs.cursorX}, ${obs.cursorY})`,
    `Active Window: ${obs.activeWindow}`,
  ]

  if (obs.openWindows.length > 0) {
    lines.push(`Open Windows: ${obs.openWindows.slice(0, 10).join(" | ")}`)
  }
  if (obs.clipboardPreview) {
    lines.push(`Clipboard: ${JSON.stringify(obs.clipboardPreview)}`)
  }

  if (obs.elements.length > 0) {
    lines.push(`Visible Interactive / Text Elements (${obs.elements.length}):`)
    for (const el of obs.elements.slice(0, 75)) {
      lines.push(
        `  [${el.id}] ${el.role} "${el.name}" center=(${el.centerX},${el.centerY}) box=(${el.x},${el.y},${el.width}x${el.height})`
      )
    }
  } else {
    lines.push(
      "Visible UI Elements: none extracted automatically (use run_command, open_app, keyboard shortcuts, or enable OCR/Vision Helper in Settings)."
    )
  }

  if (obs.perceptionNotes.length > 0) {
    lines.push(`Notes: ${obs.perceptionNotes.join(" ")}`)
  }

  return lines.join("\n")
}
