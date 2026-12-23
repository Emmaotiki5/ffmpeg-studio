# FFmpeg Studio

A modern dark Fluent Windows desktop front-end for **FFmpeg** — convert, compress, trim, extract audio, and create high-quality GIFs with live command preview and streaming progress.

## Features

- **5 Built-In Workflows** — **Convert**, **Compress** (CRF + resolution presets), **Trim** (stream-copy or re-encode), **GIF Maker** (palette-optimized), and **Extract Audio** (MP3 / WAV / M4A / FLAC).
- **Live Command Preview** — Watch the exact `ffmpeg` command update as you tweak settings, with one-click copy.
- **Real-Time Progress & Logs** — Parses live `time=`, `fps=`, and `speed=` metrics with cancel and open-output-folder controls.
- **Auto-Detection & Setup** — Automatically detects `ffmpeg` and `ffprobe` on your machine, with a one-click **Install via WinGet** helper if missing.
- **Drag & Drop Media Input** — Drop any video or audio file directly into the window to inspect metadata via `ffprobe`.

## Getting Started

```powershell
git clone https://github.com/Emmaotiki5/ffmpeg-studio.git
cd ffmpeg-studio
npm install
npm start
```

> **Requirement:** Requires `ffmpeg` on `PATH` (or install it directly from inside the app using WinGet).
