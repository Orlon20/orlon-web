import { randomBytes } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type OrlonAccount,
} from "../shared/types"

export interface PersistedState {
  deviceId: string
  settings: AppSettings
  account: OrlonAccount | null
  encryptedToken?: string
  plainToken?: string
  encryptedFallbackKey?: string
}

function getSafeStorage(): {
  isEncryptionAvailable: () => boolean
  encryptString: (plain: string) => Buffer
  decryptString: (encrypted: Buffer) => string
} | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electron = require("electron") as {
      safeStorage?: {
        isEncryptionAvailable: () => boolean
        encryptString: (plain: string) => Buffer
        decryptString: (encrypted: Buffer) => string
      }
    }
    if (electron?.safeStorage?.isEncryptionAvailable()) {
      return electron.safeStorage
    }
  } catch {
    // Running in unit tests or headless Node without Electron safeStorage
  }
  return null
}

function resolveDataDir(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electron = require("electron") as {
      app?: { getPath: (name: string) => string }
    }
    if (electron?.app?.getPath) {
      return path.join(electron.app.getPath("userData"), "oru-skydive")
    }
  } catch {
    // Fallback outside Electron
  }
  return path.join(os.homedir(), ".config", "oru-skydive")
}

function sealSecret(plain: string): { encrypted?: string; plain?: string } {
  if (!plain) return {}
  const storage = getSafeStorage()
  if (storage) {
    return { encrypted: storage.encryptString(plain).toString("base64") }
  }
  return { plain }
}

function openSecret(encrypted?: string, plain?: string): string {
  if (encrypted) {
    const storage = getSafeStorage()
    if (storage) {
      try {
        return storage.decryptString(Buffer.from(encrypted, "base64"))
      } catch {
        return ""
      }
    }
  }
  return plain ?? ""
}

export class LocalStore {
  private readonly filePath: string
  private state: PersistedState
  private token = ""

  constructor(customDir?: string) {
    const dir = customDir ?? resolveDataDir()
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    this.filePath = path.join(dir, "state.json")
    this.state = this.load()
  }

  private load(): PersistedState {
    const fallback: PersistedState = {
      deviceId: randomBytes(16).toString("hex"),
      settings: { ...DEFAULT_SETTINGS },
      account: null,
    }
    if (!existsSync(this.filePath)) {
      this.saveRaw(fallback)
      return fallback
    }
    try {
      const parsed = JSON.parse(
        readFileSync(this.filePath, "utf8")
      ) as Partial<PersistedState>
      const deviceId =
        typeof parsed.deviceId === "string" && /^[a-f0-9]{32}$/.test(parsed.deviceId)
          ? parsed.deviceId
          : randomBytes(16).toString("hex")
      const fallbackKey =
        openSecret(parsed.encryptedFallbackKey, parsed.settings?.fallbackApiKey) || ""
      this.token = openSecret(parsed.encryptedToken, parsed.plainToken)
      return {
        deviceId,
        settings: {
          ...DEFAULT_SETTINGS,
          ...(parsed.settings ?? {}),
          fallbackApiKey: fallbackKey,
        },
        account: parsed.account ?? null,
        encryptedToken: parsed.encryptedToken,
        plainToken: parsed.plainToken,
        encryptedFallbackKey: parsed.encryptedFallbackKey,
      }
    } catch {
      return fallback
    }
  }

  private saveRaw(next: PersistedState): void {
    const sealedToken = sealSecret(this.token)
    const sealedKey = sealSecret(next.settings.fallbackApiKey)
    const toDisk: PersistedState = {
      deviceId: next.deviceId,
      account: next.account,
      settings: {
        ...next.settings,
        // Keep raw key out of plaintext JSON when OS keychain encryption is active
        fallbackApiKey: sealedKey.encrypted ? "" : next.settings.fallbackApiKey,
      },
      ...(sealedToken.encrypted
        ? { encryptedToken: sealedToken.encrypted }
        : sealedToken.plain
          ? { plainToken: sealedToken.plain }
          : {}),
      ...(sealedKey.encrypted
        ? { encryptedFallbackKey: sealedKey.encrypted }
        : {}),
    }
    writeFileSync(this.filePath, JSON.stringify(toDisk, null, 2), {
      mode: 0o600,
    })
  }

  getDeviceId(): string {
    return this.state.deviceId
  }

  getSettings(): AppSettings {
    return { ...this.state.settings }
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.state = {
      ...this.state,
      settings: {
        ...this.state.settings,
        ...patch,
      },
    }
    this.saveRaw(this.state)
    return this.getSettings()
  }

  getAccount(): OrlonAccount | null {
    return this.state.account ? { ...this.state.account } : null
  }

  getToken(): string {
    return this.token
  }

  setSession(token: string, account: OrlonAccount): void {
    this.token = token
    this.state = {
      ...this.state,
      account,
    }
    this.saveRaw(this.state)
  }

  clearSession(): void {
    this.token = ""
    this.state = {
      ...this.state,
      account: null,
      encryptedToken: undefined,
      plainToken: undefined,
    }
    this.saveRaw(this.state)
  }
}
