import { contextBridge, ipcRenderer } from "electron"
import type {
  AgentSnapshot,
  AppSettings,
  OruBridge,
  OverlayState,
} from "../shared/types"

const bridge: OruBridge = {
  getSnapshot: () => ipcRenderer.invoke("oru:get-snapshot"),
  sendPrompt: (prompt: string) => ipcRenderer.invoke("oru:send-prompt", prompt),
  interrupt: () => ipcRenderer.invoke("oru:interrupt"),
  clearConversation: () => ipcRenderer.invoke("oru:clear-conversation"),
  clearAnnotations: () => ipcRenderer.invoke("oru:clear-annotations"),
  capturePreview: () => ipcRenderer.invoke("oru:capture-preview"),
  updateSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.invoke("oru:update-settings", patch),
  signInWithOrlon: () => ipcRenderer.invoke("oru:sign-in"),
  signOutOrlon: () => ipcRenderer.invoke("oru:sign-out"),
  transcribeWav: (wavBase64: string) =>
    ipcRenderer.invoke("oru:transcribe-wav", wavBase64),
  speakText: (text: string) => ipcRenderer.invoke("oru:speak-text", text),
  setHudExpanded: (expanded: boolean) =>
    ipcRenderer.invoke("oru:set-hud-expanded", expanded),
  hideHud: () => ipcRenderer.invoke("oru:hide-hud"),
  quitApp: () => ipcRenderer.invoke("oru:quit"),

  onSnapshot: (cb: (snapshot: AgentSnapshot) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, snap: AgentSnapshot) => cb(snap)
    ipcRenderer.on("oru:snapshot", handler)
    return () => ipcRenderer.removeListener("oru:snapshot", handler)
  },

  onOverlayState: (cb: (state: OverlayState) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, state: OverlayState) => cb(state)
    ipcRenderer.on("oru:overlay", handler)
    return () => ipcRenderer.removeListener("oru:overlay", handler)
  },

  onSpeakAudio: (
    cb: (payload: { text: string; audioBase64?: string; mimeType?: string }) => void
  ) => {
    const handler = (
      _e: Electron.IpcRendererEvent,
      payload: { text: string; audioBase64?: string; mimeType?: string }
    ) => cb(payload)
    ipcRenderer.on("oru:speak-audio", handler)
    return () => ipcRenderer.removeListener("oru:speak-audio", handler)
  },

  onFocusInput: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on("oru:focus-input", handler)
    return () => ipcRenderer.removeListener("oru:focus-input", handler)
  },
}

contextBridge.exposeInMainWorld("oru", bridge)
