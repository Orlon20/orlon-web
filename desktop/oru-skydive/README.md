# Oru Skydive

**Oru Skydive** is a standalone Electron desktop assistant powered by **Oru** (Orlon's animated pixel companion) and **Orlon's DeepSeek backend** (`gpurouter:deepseek/deepseek-v4-flash`, `gpurouter:deepseek/deepseek-r1-0528`, or direct GPU Router / MartLLM API keys).

## Features

- **Floating Animated Oru Companion HUD**: Always-on-top transparent dock with pixel-animated Oru poses (`idle`, `watch`, `search`, `think`, `work`, `build`, `paint`, `dance`, `wave`, `error`) plus customizable accessories and tints.
- **Full-Screen Skydive Visual Overlay**: Click-through transparent overlay that renders glowing highlight boxes, click ripples, directional arrows, callouts, and an active screen edge glow with instant `Esc` emergency stop.
- **Real-Time Desktop Control**: Mouse clicks, scrolling, typing, keyboard shortcuts, app/URL launching, and shell automation across Linux (Wayland/X11 via `ydotool`/`wtype`/`xdotool`), macOS, and Windows.
- **Hybrid Screen Perception for DeepSeek**: Captures desktop frames plus active window metadata, Linux AT-SPI2 accessibility trees, optional `tesseract` OCR bounding boxes, and optional vision-helper summaries so DeepSeek can accurately see and target UI elements.
- **Voice-First + Interruptible Loop**: Speak or type to Oru; interrupt or steer mid-task at any time. Uses Orlon's `/api/orlon/voice/transcribe` and `/v1/speak` endpoints with automatic local/browser speech fallbacks.
- **Orlon Browser PKCE Sign-In**: Connects cleanly to your Orlon account (`https://orlon.org/auth/code` → `/api/orlon/code-auth/exchange` → `/api/orlon/code-chat/chat/completions`) with encrypted local token storage (`safeStorage`) plus GPU Router / MartLLM / custom OpenAI-compatible API key fallbacks.

## Quick Start

```bash
cd desktop/oru-skydive
npm install
npm start
```

Or run in hot-reload dev mode:

```bash
npm run dev
```

## Shortcuts

- `Ctrl+Shift+O` (or `Cmd+Shift+O` on macOS): Summon / hide Oru HUD from anywhere.
- `Esc` (while Oru is actively running): Immediately interrupt and pause Oru.

## Linux Wayland Notes

On Wayland desktops (such as Nobara / Fedora GNOME or KDE):
- **Typing**: Uses `wtype` automatically when installed.
- **Mouse clicks & movement**: Uses `ydotool`. Make sure `ydotoold` is running (`systemctl --user enable --now ydotoold` or `sudo ydotoold`) if pointer clicks need uinput access.
- **OCR (optional)**: Install `tesseract` (`sudo dnf install tesseract`) to let DeepSeek read any visible screen text with exact pixel coordinates.
