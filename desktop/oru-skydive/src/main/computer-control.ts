import { execFile, spawn } from "node:child_process"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)

export interface ControlCapabilities {
  platform: string
  sessionType: string
  pointerTool: string
  keyboardTool: string
  notes: string[]
}

async function hasBin(bin: string): Promise<boolean> {
  const finder = process.platform === "win32" ? "where" : "which"
  try {
    await execFileAsync(finder, [bin], { timeout: 2000 })
    return true
  } catch {
    return false
  }
}

export function clampCoords(
  x: number,
  y: number,
  width: number,
  height: number
): { x: number; y: number } {
  return {
    x: Math.max(0, Math.min(Math.max(1, width - 1), Math.round(x))),
    y: Math.max(0, Math.min(Math.max(1, height - 1), Math.round(y))),
  }
}

export function normalizeKeyCombo(combo: string): string[] {
  return combo
    .split("+")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
    .map((key) => {
      switch (key) {
        case "cmd":
        case "command":
        case "meta":
        case "win":
          return "super"
        case "control":
          return "ctrl"
        case "option":
          return "alt"
        case "return":
          return "enter"
        case "esc":
          return "escape"
        case "del":
          return "delete"
        case "pgup":
          return "pageup"
        case "pgdn":
          return "pagedown"
        default:
          return key
      }
    })
}

const LINUX_KEYCODES: Record<string, number> = {
  escape: 1,
  "1": 2,
  "2": 3,
  "3": 4,
  "4": 5,
  "5": 6,
  "6": 7,
  "7": 8,
  "8": 9,
  "9": 10,
  "0": 11,
  minus: 12,
  equal: 13,
  backspace: 14,
  tab: 15,
  q: 16,
  w: 17,
  e: 18,
  r: 19,
  t: 20,
  y: 21,
  u: 22,
  i: 23,
  o: 24,
  p: 25,
  enter: 28,
  ctrl: 29,
  a: 30,
  s: 31,
  d: 32,
  f: 33,
  g: 34,
  h: 35,
  j: 36,
  k: 37,
  l: 38,
  shift: 42,
  z: 44,
  x: 45,
  c: 46,
  v: 47,
  b: 48,
  n: 49,
  m: 50,
  alt: 56,
  space: 57,
  f1: 59,
  f2: 60,
  f3: 61,
  f4: 62,
  f5: 63,
  f6: 64,
  f7: 65,
  f8: 66,
  f9: 67,
  f10: 68,
  f11: 87,
  f12: 88,
  up: 103,
  pageup: 104,
  left: 105,
  right: 106,
  end: 107,
  down: 108,
  pagedown: 109,
  insert: 110,
  delete: 111,
  super: 125,
}

const XDOTOOL_KEY_MAP: Record<string, string> = {
  ctrl: "ctrl",
  alt: "alt",
  shift: "shift",
  super: "super",
  enter: "Return",
  escape: "Escape",
  tab: "Tab",
  space: "space",
  backspace: "BackSpace",
  delete: "Delete",
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
  pageup: "Page_Up",
  pagedown: "Page_Down",
  home: "Home",
  end: "End",
}

export class ComputerController {
  private cachedCaps: ControlCapabilities | null = null

  async getCapabilities(): Promise<ControlCapabilities> {
    if (this.cachedCaps) return this.cachedCaps
    const platform = process.platform
    const sessionType =
      platform === "linux"
        ? process.env.XDG_SESSION_TYPE || (process.env.WAYLAND_DISPLAY ? "wayland" : "x11")
        : platform
    const notes: string[] = []

    if (platform === "linux") {
      const [hasYdotool, hasXdotool, hasWtype] = await Promise.all([
        hasBin("ydotool"),
        hasBin("xdotool"),
        hasBin("wtype"),
      ])
      const isWayland = sessionType.toLowerCase() === "wayland"
      let pointerTool = "none"
      let keyboardTool = "none"

      if (isWayland) {
        if (hasYdotool) pointerTool = "ydotool"
        else if (hasXdotool) pointerTool = "xdotool"
        if (hasWtype) keyboardTool = "wtype"
        else if (hasYdotool) keyboardTool = "ydotool"
        else if (hasXdotool) keyboardTool = "xdotool"
        if (pointerTool === "ydotool") {
          notes.push("Wayland input uses ydotool (make sure ydotoold is running for pointer clicks).")
        }
      } else {
        if (hasXdotool) {
          pointerTool = "xdotool"
          keyboardTool = "xdotool"
        } else if (hasYdotool) {
          pointerTool = "ydotool"
          keyboardTool = "ydotool"
        }
      }

      if (pointerTool === "none") {
        notes.push("Install ydotool (Wayland) or xdotool (X11) for mouse control.")
      }
      this.cachedCaps = { platform, sessionType, pointerTool, keyboardTool, notes }
      return this.cachedCaps
    }

    if (platform === "darwin") {
      const hasCliclick = await hasBin("cliclick")
      this.cachedCaps = {
        platform,
        sessionType: "quartz",
        pointerTool: hasCliclick ? "cliclick" : "python3-quartz",
        keyboardTool: "osascript",
        notes: hasCliclick
          ? []
          : ["Grant Accessibility permission to Oru Skydive in System Settings → Privacy & Security."],
      }
      return this.cachedCaps
    }

    this.cachedCaps = {
      platform,
      sessionType: "win32",
      pointerTool: "powershell-user32",
      keyboardTool: "powershell-sendkeys",
      notes: [],
    }
    return this.cachedCaps
  }

  async moveMouse(x: number, y: number, displayW: number, displayH: number): Promise<string> {
    const pt = clampCoords(x, y, displayW, displayH)
    const caps = await this.getCapabilities()

    if (process.platform === "linux") {
      if (caps.pointerTool === "ydotool") {
        await execFileAsync("ydotool", ["mousemove", "--absolute", "-x", String(pt.x), "-y", String(pt.y)], {
          timeout: 4000,
        })
        return `Moved cursor to (${pt.x}, ${pt.y}).`
      }
      if (caps.pointerTool === "xdotool") {
        await execFileAsync("xdotool", ["mousemove", "--sync", String(pt.x), String(pt.y)], {
          timeout: 4000,
        })
        return `Moved cursor to (${pt.x}, ${pt.y}).`
      }
      throw new Error("No Linux mouse driver found (install ydotool or xdotool).")
    }

    if (process.platform === "darwin") {
      if (caps.pointerTool === "cliclick") {
        await execFileAsync("cliclick", [`m:${pt.x},${pt.y}`], { timeout: 4000 })
      } else {
        await execFileAsync(
          "python3",
          [
            "-c",
            `import Quartz; Quartz.CGEventPost(Quartz.kCGHIDEventTap, Quartz.CGEventCreateMouseEvent(None, Quartz.kCGEventMouseMoved, (${pt.x}, ${pt.y}), 0))`,
          ],
          { timeout: 4000 }
        )
      }
      return `Moved cursor to (${pt.x}, ${pt.y}).`
    }

    await execFileAsync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${pt.x}, ${pt.y})`,
      ],
      { timeout: 4000 }
    )
    return `Moved cursor to (${pt.x}, ${pt.y}).`
  }

  async click(opts: {
    x: number
    y: number
    displayW: number
    displayH: number
    button?: "left" | "right" | "middle"
    clicks?: number
  }): Promise<string> {
    const pt = clampCoords(opts.x, opts.y, opts.displayW, opts.displayH)
    const button = opts.button ?? "left"
    const clicks = Math.max(1, Math.min(3, opts.clicks ?? 1))
    const caps = await this.getCapabilities()

    await this.moveMouse(pt.x, pt.y, opts.displayW, opts.displayH)

    if (process.platform === "linux") {
      if (caps.pointerTool === "ydotool") {
        // ydotool click codes: 0xC0 left, 0xC1 right, 0xC2 middle
        const code = button === "right" ? "0xC1" : button === "middle" ? "0xC2" : "0xC0"
        const args = ["click", "--repeat", String(clicks), code]
        await execFileAsync("ydotool", args, { timeout: 4000 })
        return `Clicked ${button} (${clicks}x) at (${pt.x}, ${pt.y}).`
      }
      if (caps.pointerTool === "xdotool") {
        const btnNum = button === "right" ? "3" : button === "middle" ? "2" : "1"
        await execFileAsync("xdotool", ["click", "--repeat", String(clicks), btnNum], {
          timeout: 4000,
        })
        return `Clicked ${button} (${clicks}x) at (${pt.x}, ${pt.y}).`
      }
      throw new Error("No Linux mouse driver available.")
    }

    if (process.platform === "darwin") {
      if (caps.pointerTool === "cliclick") {
        const prefix =
          button === "right" ? "rc" : clicks >= 2 ? "dc" : "c"
        await execFileAsync("cliclick", [`${prefix}:${pt.x},${pt.y}`], { timeout: 4000 })
      } else {
        const down =
          button === "right" ? "Quartz.kCGEventRightMouseDown" : "Quartz.kCGEventLeftMouseDown"
        const up =
          button === "right" ? "Quartz.kCGEventRightMouseUp" : "Quartz.kCGEventLeftMouseUp"
        const btn = button === "right" ? "Quartz.kCGMouseButtonRight" : "Quartz.kCGMouseButtonLeft"
        await execFileAsync(
          "python3",
          [
            "-c",
            `import Quartz, time
for _ in range(${clicks}):
  Quartz.CGEventPost(Quartz.kCGHIDEventTap, Quartz.CGEventCreateMouseEvent(None, ${down}, (${pt.x}, ${pt.y}), ${btn}))
  Quartz.CGEventPost(Quartz.kCGHIDEventTap, Quartz.CGEventCreateMouseEvent(None, ${up}, (${pt.x}, ${pt.y}), ${btn}))
  time.sleep(0.04)`,
          ],
          { timeout: 4000 }
        )
      }
      return `Clicked ${button} (${clicks}x) at (${pt.x}, ${pt.y}).`
    }

    const downFlag = button === "right" ? "0x0008" : "0x0002"
    const upFlag = button === "right" ? "0x0010" : "0x0004"
    await execFileAsync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        `$sig='[DllImport("user32.dll")] public static extern void mouse_event(int f,int dx,int dy,int d,int i);'; $m=Add-Type -MemberDefinition $sig -Name U -Namespace W -PassThru; for($k=0;$k -lt ${clicks};$k++){$m::mouse_event(${downFlag},0,0,0,0);$m::mouse_event(${upFlag},0,0,0,0)}`,
      ],
      { timeout: 4000 }
    )
    return `Clicked ${button} (${clicks}x) at (${pt.x}, ${pt.y}).`
  }

  async scroll(opts: {
    x: number
    y: number
    displayW: number
    displayH: number
    deltaY: number
  }): Promise<string> {
    const pt = clampCoords(opts.x, opts.y, opts.displayW, opts.displayH)
    const steps = Math.max(1, Math.min(20, Math.round(Math.abs(opts.deltaY))))
    const dir = opts.deltaY < 0 ? "up" : "down"
    const caps = await this.getCapabilities()

    await this.moveMouse(pt.x, pt.y, opts.displayW, opts.displayH)

    if (process.platform === "linux") {
      if (caps.pointerTool === "ydotool") {
        const yArg = dir === "up" ? String(steps) : String(-steps)
        await execFileAsync("ydotool", ["mousemove", "--wheel", "-x", "0", "-y", yArg], {
          timeout: 4000,
        })
        return `Scrolled ${dir} ${steps} ticks at (${pt.x}, ${pt.y}).`
      }
      if (caps.pointerTool === "xdotool") {
        const btn = dir === "up" ? "4" : "5"
        await execFileAsync("xdotool", ["click", "--repeat", String(steps), btn], {
          timeout: 4000,
        })
        return `Scrolled ${dir} ${steps} ticks at (${pt.x}, ${pt.y}).`
      }
    }

    if (process.platform === "darwin") {
      const amount = dir === "up" ? steps : -steps
      await execFileAsync(
        "python3",
        [
          "-c",
          `import Quartz; Quartz.CGEventPost(Quartz.kCGHIDEventTap, Quartz.CGEventCreateScrollWheelEvent(None, Quartz.kCGScrollEventUnitLine, 1, ${amount}))`,
        ],
        { timeout: 4000 }
      )
      return `Scrolled ${dir} ${steps} lines at (${pt.x}, ${pt.y}).`
    }

    const wheel = (dir === "up" ? 120 : -120) * steps
    await execFileAsync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        `$sig='[DllImport("user32.dll")] public static extern void mouse_event(int f,int dx,int dy,int d,int i);'; $m=Add-Type -MemberDefinition $sig -Name US -Namespace W -PassThru; $m::mouse_event(0x0800,0,0,${wheel},0)`,
      ],
      { timeout: 4000 }
    )
    return `Scrolled ${dir} ${steps} ticks at (${pt.x}, ${pt.y}).`
  }

  async typeText(text: string): Promise<string> {
    if (!text) return "Nothing to type."
    const caps = await this.getCapabilities()

    if (process.platform === "linux") {
      if (caps.keyboardTool === "wtype") {
        await execFileAsync("wtype", [text], { timeout: 6000 })
        return `Typed ${text.length} characters.`
      }
      if (caps.keyboardTool === "ydotool") {
        await execFileAsync("ydotool", ["type", "--delay", "8", text], { timeout: 8000 })
        return `Typed ${text.length} characters.`
      }
      if (caps.keyboardTool === "xdotool") {
        await execFileAsync("xdotool", ["type", "--clearmodifiers", "--delay", "12", text], {
          timeout: 8000,
        })
        return `Typed ${text.length} characters.`
      }
      throw new Error("No Linux keyboard driver found (install wtype, ydotool, or xdotool).")
    }

    if (process.platform === "darwin") {
      const escaped = text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')
      await execFileAsync(
        "osascript",
        ["-e", `tell application "System Events" to keystroke "${escaped}"`],
        { timeout: 6000 }
      )
      return `Typed ${text.length} characters.`
    }

    const escaped = text.replace(/([+^%~(){}[\]])/g, "{$1}").replace(/'/g, "''")
    await execFileAsync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${escaped}')`,
      ],
      { timeout: 6000 }
    )
    return `Typed ${text.length} characters.`
  }

  async pressKeys(combo: string): Promise<string> {
    const keys = normalizeKeyCombo(combo)
    if (keys.length === 0) throw new Error("Empty key combination.")
    const caps = await this.getCapabilities()

    if (process.platform === "linux") {
      if (caps.keyboardTool === "wtype") {
        const args: string[] = []
        const mods = keys.slice(0, -1)
        const mainKey = keys[keys.length - 1]
        for (const m of mods) {
          args.push("-M", m === "super" ? "logo" : m)
        }
        const mappedMain =
          mainKey === "enter"
            ? "Return"
            : mainKey === "escape"
              ? "Escape"
              : mainKey === "tab"
                ? "Tab"
                : mainKey === "backspace"
                  ? "BackSpace"
                  : mainKey === "space"
                    ? "space"
                    : mainKey
        args.push("-k", mappedMain)
        for (const m of [...mods].reverse()) {
          args.push("-m", m === "super" ? "logo" : m)
        }
        await execFileAsync("wtype", args, { timeout: 4000 })
        return `Pressed ${keys.join("+")}.`
      }
      if (caps.keyboardTool === "ydotool") {
        const codes = keys.map((k) => LINUX_KEYCODES[k]).filter((c): c is number => Boolean(c))
        if (codes.length === 0) throw new Error(`Unsupported key combo for ydotool: ${combo}`)
        const seq = [
          ...codes.map((c) => `${c}:1`),
          ...[...codes].reverse().map((c) => `${c}:0`),
        ]
        await execFileAsync("ydotool", ["key", ...seq], { timeout: 4000 })
        return `Pressed ${keys.join("+")}.`
      }
      if (caps.keyboardTool === "xdotool") {
        const mapped = keys.map((k) => XDOTOOL_KEY_MAP[k] ?? k).join("+")
        await execFileAsync("xdotool", ["key", "--clearmodifiers", mapped], { timeout: 4000 })
        return `Pressed ${keys.join("+")}.`
      }
      throw new Error("No Linux keyboard driver found.")
    }

    if (process.platform === "darwin") {
      const mods = keys.slice(0, -1).map((m) => {
        if (m === "super") return "command down"
        if (m === "ctrl") return "control down"
        if (m === "alt") return "option down"
        if (m === "shift") return "shift down"
        return ""
      }).filter(Boolean)
      const mainKey = keys[keys.length - 1]
      const usingClause = mods.length > 0 ? ` using {${mods.join(", ")}}` : ""
      if (mainKey === "enter") {
        await execFileAsync(
          "osascript",
          ["-e", `tell application "System Events" to key code 36${usingClause}`],
          { timeout: 4000 }
        )
      } else if (mainKey === "escape") {
        await execFileAsync(
          "osascript",
          ["-e", `tell application "System Events" to key code 53${usingClause}`],
          { timeout: 4000 }
        )
      } else if (mainKey === "tab") {
        await execFileAsync(
          "osascript",
          ["-e", `tell application "System Events" to key code 48${usingClause}`],
          { timeout: 4000 }
        )
      } else {
        await execFileAsync(
          "osascript",
          ["-e", `tell application "System Events" to keystroke "${mainKey}"${usingClause}`],
          { timeout: 4000 }
        )
      }
      return `Pressed ${keys.join("+")}.`
    }

    // Windows SendKeys fallback
    const mapWin = (k: string) =>
      k === "ctrl" ? "^" : k === "alt" ? "%" : k === "shift" ? "+" : k === "enter" ? "{ENTER}" : k === "tab" ? "{TAB}" : k === "escape" ? "{ESC}" : k
    const seq = keys.map(mapWin).join("")
    await execFileAsync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${seq}')`,
      ],
      { timeout: 4000 }
    )
    return `Pressed ${keys.join("+")}.`
  }

  async openAppOrUrl(target: string): Promise<string> {
    const clean = target.trim()
    if (!clean) throw new Error("Missing app name or URL.")

    if (/^https?:\/\//i.test(clean)) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { shell } = require("electron") as typeof import("electron")
      await shell.openExternal(clean)
      return `Opened URL: ${clean}`
    }

    if (process.platform === "linux") {
      const child = spawn(clean, [], { detached: true, stdio: "ignore" })
      child.unref()
      return `Launched "${clean}".`
    }
    if (process.platform === "darwin") {
      await execFileAsync("open", ["-a", clean], { timeout: 5000 })
      return `Launched "${clean}".`
    }
    const child = spawn("cmd", ["/c", "start", "", clean], {
      detached: true,
      stdio: "ignore",
    })
    child.unref()
    return `Launched "${clean}".`
  }

  async runShellCommand(command: string, timeoutMs = 15_000): Promise<string> {
    const shell = process.platform === "win32" ? "powershell" : "/bin/bash"
    const args =
      process.platform === "win32"
        ? ["-NoProfile", "-Command", command]
        : ["-lc", command]
    const { stdout, stderr } = await execFileAsync(shell, args, {
      timeout: timeoutMs,
      maxBuffer: 2 * 1024 * 1024,
    })
    const out = [stdout?.trim(), stderr?.trim() ? `STDERR:\n${stderr.trim()}` : ""]
      .filter(Boolean)
      .join("\n")
    return out ? out.slice(0, 4000) : "(command completed with no output)"
  }
}
