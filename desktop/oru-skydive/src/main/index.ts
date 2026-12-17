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
import {
  ORLON_WEB_ORIGIN,
  type AppSettings,
  type OverlayState,
} from "../shared/types"
import { signInWithOrlonBrowser } from "./auth"
import { SkydiveAgent } from "./skydive-agent"
import { LocalStore } from "./store"
import { synthesizeOruVoice, transcribeWithOrlon } from "./voice"

if (process.platform === "linux") {
  app.commandLine.appendSwitch("enable-transparent-visuals")
}

let hudWindow: BrowserWindow | null = null
let overlayWindow: BrowserWindow | null = null
let tray: Tray | null = null
let escapeRegistered = false

type HudMode = "signin" | "compact" | "expanded"

const HUD_DIMS: Record<HudMode, { width: number; height: number }> = {
  signin: { width: 380, height: 320 },
  compact: { width: 540, height: 68 },
  expanded: { width: 540, height: 470 },
}

let currentHudMode: HudMode = "signin"

function loadRendererPage(win: BrowserWindow, page: "hud.html" | "overlay.html"): void {
  const devServer = process.env.ORU_DEV_SERVER
  if (devServer) {
    void win.loadURL(`${devServer.replace(/\/$/, "")}/${page}`)
    return
  }
  void win.loadFile(path.join(__dirname, "..", "..", "renderer", page))
}

function createTrayIcon() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 18 14" shape-rendering="crispEdges">
    <rect x="6" y="3" width="2" height="1" fill="#f4f4f5"/>
    <rect x="10" y="3" width="2" height="1" fill="#f4f4f5"/>
    <rect x="5" y="4" width="8" height="1" fill="#f4f4f5"/>
    <rect x="4" y="5" width="10" height="6" fill="#f4f4f5"/>
    <rect x="6" y="6" width="2" height="2" fill="#121214"/>
    <rect x="10" y="6" width="2" height="2" fill="#121214"/>
    <rect x="3" y="7" width="1" height="2" fill="#f4f4f5"/>
    <rect x="14" y="7" width="1" height="2" fill="#f4f4f5"/>
    <rect x="5" y="11" width="3" height="1" fill="#f4f4f5"/>
    <rect x="10" y="11" width="3" height="1" fill="#f4f4f5"/>
  </svg>`
  return nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`
  )
}

function computeHudBounds(mode: HudMode, keepAnchor = false) {
  const workArea = screen.getPrimaryDisplay().workArea
  const { width, height } = HUD_DIMS[mode]

  if (mode === "signin") {
    return {
      x: Math.round(workArea.x + (workArea.width - width) / 2),
      y: Math.round(workArea.y + (workArea.height - height) / 2),
      width,
      height,
    }
  }

  if (keepAnchor && hudWindow && !hudWindow.isDestroyed()) {
    const prev = hudWindow.getBounds()
    const centerX = prev.x + prev.width / 2
    const bottomY = prev.y + prev.height
    const x = Math.max(
      workArea.x + 12,
      Math.min(workArea.x + workArea.width - width - 12, Math.round(centerX - width / 2))
    )
    const y = Math.max(
      workArea.y + 12,
      Math.min(workArea.y + workArea.height - height - 12, Math.round(bottomY - height))
    )
    return { x, y, width, height }
  }

  return {
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + workArea.height - height - 32),
    width,
    height,
  }
}

function applyHudMode(mode: HudMode) {
  if (!hudWindow || hudWindow.isDestroyed()) return
  const prevMode = currentHudMode
  currentHudMode = mode
  const keepAnchor = prevMode !== "signin" && mode !== "signin"
  const bounds = computeHudBounds(mode, keepAnchor)
  hudWindow.setMinimumSize(bounds.width, bounds.height)
  hudWindow.setMaximumSize(bounds.width, bounds.height)
  hudWindow.setBounds(bounds, false)
}

function createWindows(signedIn: boolean) {
  const display = screen.getPrimaryDisplay()
  const { x, y, width, height } = display.bounds

  // Keep overlay hidden until Oru actually has something to draw on screen.
  // This prevents Wayland compositors from showing a permanent full-screen transparent layer.
  overlayWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    show: false,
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
  loadRendererPage(overlayWindow, "overlay.html")

  currentHudMode = signedIn ? "compact" : "signin"
  const initialBounds = computeHudBounds(currentHudMode, false)

  // Solid Graphite surface avoids transparent-window compositor glitches on Linux Wayland.
  hudWindow = new BrowserWindow({
    ...initialBounds,
    backgroundColor: "#121214",
    frame: false,
    transparent: false,
    roundedCorners: true,
    hasShadow: true,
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
  loadRendererPage(hudWindow, "hud.html")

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
      if (!overlayWindow || overlayWindow.isDestroyed()) return
      const shouldShow = state.active || state.annotations.length > 0
      overlayWindow.webContents.send("oru:overlay", state)
      if (shouldShow && !overlayWindow.isVisible()) {
        overlayWindow.showInactive()
      } else if (!shouldShow && overlayWindow.isVisible()) {
        overlayWindow.hide()
      }
    },
    onSpeak: (payload) => {
      if (hudWindow && !hudWindow.isDestroyed()) {
        hudWindow.webContents.send("oru:speak-audio", payload)
      }
    },
  })

  createWindows(Boolean(store.getToken()))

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
      // ignore busy shortcut
    }
  }

  registerHotkey(store.getSettings().hotkey)

  try {
    tray = new Tray(createTrayIcon())
    tray.setToolTip("Oru — Orlon Desktop Assistant")
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Open Oru", click: () => showAndFocusHud() },
        { label: "Stop Task", click: () => agent.interrupt() },
        { type: "separator" },
        { label: "Quit Oru", click: () => app.quit() },
      ])
    )
    tray.on("click", () => showAndFocusHud())
  } catch {
    // Tray optional
  }

  ipcMain.handle("oru:get-snapshot", () => agent.getSnapshot())
  ipcMain.handle("oru:send-prompt", (_e, prompt: string) => agent.sendPrompt(prompt))
  ipcMain.handle("oru:interrupt", () => agent.interrupt())
  ipcMain.handle("oru:clear-conversation", () => agent.clearConversation())
  ipcMain.handle("oru:clear-annotations", () => agent.clearAnnotations())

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
    const result = await signInWithOrlonBrowser({
      orlonOrigin: ORLON_WEB_ORIGIN,
      openExternal: (url) => shell.openExternal(url),
    })
    if (result.ok && result.token && result.account) {
      store.setSession(result.token, result.account)
      agent.onAuthChanged()
      applyHudMode("compact")
      showAndFocusHud()
      return { ok: true, account: result.account }
    }
    return { ok: false, error: result.error ?? "Sign-in was not completed." }
  })

  ipcMain.handle("oru:sign-out", () => {
    store.clearSession()
    agent.clearConversation()
    agent.onAuthChanged()
    applyHudMode("signin")
  })

  ipcMain.handle("oru:transcribe-wav", (_e, wavBase64: string) =>
    transcribeWithOrlon({
      wavBase64,
      token: store.getToken(),
      deviceId: store.getDeviceId(),
    })
  )

  ipcMain.handle("oru:speak-text", (_e, text: string) =>
    synthesizeOruVoice({
      text,
      token: store.getToken(),
      deviceId: store.getDeviceId(),
    })
  )

  ipcMain.handle("oru:set-hud-mode", (_e, mode: HudMode) => {
    applyHudMode(mode)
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
