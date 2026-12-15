import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  shell,
  Tray,
} from "electron"
import path from "node:path"
import type { AppSettings, OverlayState } from "../shared/types"
import { signInWithOrlonBrowser } from "./auth"
import { SkydiveAgent } from "./skydive-agent"
import { LocalStore } from "./store"
import { synthesizeOruVoice, transcribeWithOrlon } from "./voice"

// Improves transparent overlay rendering on Linux Wayland/X11 compositors
if (process.platform === "linux") {
  app.commandLine.appendSwitch("enable-transparent-visuals")
}

let hudWindow: BrowserWindow | null = null
let overlayWindow: BrowserWindow | null = null
let tray: Tray | null = null
let escapeRegistered = false

const HUD_WIDTH = 480
const HUD_COMPACT_HEIGHT = 176
const HUD_EXPANDED_HEIGHT = 560

function rendererUrl(page: "hud.html" | "overlay.html"): string {
  const devServer = process.env.ORU_DEV_SERVER
  if (devServer) {
    return `${devServer.replace(/\/$/, "")}/${page}`
  }
  return `file://${path.join(__dirname, "..", "..", "renderer", page)}`
}

function createTrayIcon() {
  // Crisp 18x18 pixel-art Oru silhouette as an inline SVG data URL
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 18 14" shape-rendering="crispEdges">
    <rect x="6" y="3" width="2" height="1" fill="#38bdf8"/>
    <rect x="10" y="3" width="2" height="1" fill="#38bdf8"/>
    <rect x="5" y="4" width="8" height="1" fill="#38bdf8"/>
    <rect x="4" y="5" width="10" height="6" fill="#38bdf8"/>
    <rect x="6" y="6" width="2" height="2" fill="#09090b"/>
    <rect x="10" y="6" width="2" height="2" fill="#09090b"/>
    <rect x="3" y="7" width="1" height="2" fill="#38bdf8"/>
    <rect x="14" y="7" width="1" height="2" fill="#38bdf8"/>
    <rect x="5" y="11" width="3" height="1" fill="#38bdf8"/>
    <rect x="10" y="11" width="3" height="1" fill="#38bdf8"/>
  </svg>`
  return nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`
  )
}

function createWindows() {
  const display = screen.getPrimaryDisplay()
  const { x, y, width, height } = display.bounds
  const workArea = display.workArea

  overlayWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    enableLargerThanScreen: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  overlayWindow.setIgnoreMouseEvents(true, { forward: true })
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  overlayWindow.setAlwaysOnTop(true, "screen-saver")
  void overlayWindow.loadURL(rendererUrl("overlay.html"))

  const hudX = Math.round(workArea.x + (workArea.width - HUD_WIDTH) / 2)
  const hudY = Math.round(workArea.y + workArea.height - HUD_COMPACT_HEIGHT - 24)

  hudWindow = new BrowserWindow({
    x: hudX,
    y: hudY,
    width: HUD_WIDTH,
    height: HUD_COMPACT_HEIGHT,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  hudWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  hudWindow.setAlwaysOnTop(true, "floating")
  void hudWindow.loadURL(rendererUrl("hud.html"))

  hudWindow.on("closed", () => {
    hudWindow = null
  })
  overlayWindow.on("closed", () => {
    overlayWindow = null
  })
}

function showAndFocusHud() {
  if (!hudWindow || hudWindow.isDestroyed()) return
  if (!hudWindow.isVisible()) hudWindow.show()
  hudWindow.focus()
  hudWindow.webContents.send("oru:focus-input")
}

function syncEscapeInterrupt(running: boolean, onInterrupt: () => void) {
  if (running && !escapeRegistered) {
    try {
      escapeRegistered = globalShortcut.register("Escape", onInterrupt)
    } catch {
      escapeRegistered = false
    }
  } else if (!running && escapeRegistered) {
    globalShortcut.unregister("Escape")
    escapeRegistered = false
  }
}

void app.whenReady().then(() => {
  const store = new LocalStore()

  const agent = new SkydiveAgent({
    store,
    onSnapshot: (snap) => {
      syncEscapeInterrupt(snap.running, () => agent.interrupt())
      if (hudWindow && !hudWindow.isDestroyed()) {
        hudWindow.webContents.send("oru:snapshot", snap)
      }
    },
    onOverlay: (state: OverlayState) => {
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.webContents.send("oru:overlay", state)
      }
    },
    onSpeak: (payload) => {
      if (hudWindow && !hudWindow.isDestroyed()) {
        hudWindow.webContents.send("oru:speak-audio", payload)
      }
    },
  })

  createWindows()

  const registerHotkey = (shortcut: string) => {
    globalShortcut.unregisterAll()
    escapeRegistered = false
    try {
      globalShortcut.register(shortcut, () => {
        if (!hudWindow || hudWindow.isDestroyed()) return
        if (hudWindow.isVisible() && hudWindow.isFocused()) {
          hudWindow.hide()
        } else {
          showAndFocusHud()
        }
      })
    } catch {
      // Invalid or busy shortcut
    }
  }

  registerHotkey(store.getSettings().hotkey)

  try {
    tray = new Tray(createTrayIcon())
    tray.setToolTip("Oru Skydive — Orlon DeepSeek Desktop Assistant")
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Summon Oru", click: () => showAndFocusHud() },
        { label: "Stop Active Task", click: () => agent.interrupt() },
        { label: "Clear Screen Overlays", click: () => agent.clearAnnotations() },
        { type: "separator" },
        { label: "Quit Oru Skydive", click: () => app.quit() },
      ])
    )
    tray.on("click", () => showAndFocusHud())
  } catch {
    // Tray icon optional on minimal Wayland panels
  }

  ipcMain.handle("oru:get-snapshot", () => agent.getSnapshot())
  ipcMain.handle("oru:send-prompt", (_e, prompt: string) => agent.sendPrompt(prompt))
  ipcMain.handle("oru:interrupt", () => agent.interrupt())
  ipcMain.handle("oru:clear-conversation", () => agent.clearConversation())
  ipcMain.handle("oru:clear-annotations", () => agent.clearAnnotations())
  ipcMain.handle("oru:capture-preview", () => agent.capturePreview())

  ipcMain.handle("oru:update-settings", (_e, patch: Partial<AppSettings>) => {
    const prevHotkey = store.getSettings().hotkey
    const next = store.updateSettings(patch)
    if (patch.hotkey && patch.hotkey !== prevHotkey) {
      registerHotkey(next.hotkey)
    }
    agent.emitSnapshot()
    return next
  })

  ipcMain.handle("oru:sign-in", async () => {
    const settings = store.getSettings()
    const result = await signInWithOrlonBrowser({
      orlonOrigin: settings.orlonOrigin,
      openExternal: (url) => shell.openExternal(url),
    })
    if (result.ok && result.token && result.account) {
      store.setSession(result.token, result.account)
      agent.emitSnapshot()
      return { ok: true, account: result.account }
    }
    return { ok: false, error: result.error ?? "Sign-in failed." }
  })

  ipcMain.handle("oru:sign-out", () => {
    store.clearSession()
    agent.emitSnapshot()
  })

  ipcMain.handle("oru:transcribe-wav", (_e, wavBase64: string) =>
    transcribeWithOrlon({
      wavBase64,
      settings: store.getSettings(),
      token: store.getToken(),
      deviceId: store.getDeviceId(),
    })
  )

  ipcMain.handle("oru:speak-text", (_e, text: string) =>
    synthesizeOruVoice({
      text,
      settings: store.getSettings(),
      token: store.getToken(),
      deviceId: store.getDeviceId(),
    })
  )

  ipcMain.handle("oru:set-hud-expanded", (_e, expanded: boolean) => {
    if (!hudWindow || hudWindow.isDestroyed()) return
    const bounds = hudWindow.getBounds()
    const nextH = expanded ? HUD_EXPANDED_HEIGHT : HUD_COMPACT_HEIGHT
    const bottomY = bounds.y + bounds.height
    const workArea = screen.getPrimaryDisplay().workArea
    const nextY = Math.max(workArea.y + 12, bottomY - nextH)
    hudWindow.setBounds({ x: bounds.x, y: nextY, width: HUD_WIDTH, height: nextH }, true)
  })

  ipcMain.handle("oru:hide-hud", () => {
    hudWindow?.hide()
  })

  ipcMain.handle("oru:quit", () => {
    app.quit()
  })

  app.on("will-quit", () => {
    globalShortcut.unregisterAll()
    agent.dispose()
  })
})

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit()
  }
})
