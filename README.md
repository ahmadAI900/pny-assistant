<div align="center">

<img src="logos/logo-bw-2k.png" alt="PNY Assistant" width="560">

# PNY Assistant

**Your private AI studio: chat, code, create images and video, and let an agent work on your PC — all on your own machine.**

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/ahmadAI900/pny-assistant?label=release&color=8b5cf6)](https://github.com/ahmadAI900/pny-assistant/releases/latest)
[![Platform: Windows 10 / 11](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D6)](#download)
[![Based on Locally Uncensored](https://img.shields.io/badge/based%20on-Locally%20Uncensored-8b5cf6)](https://github.com/PurpleDoubleD/locally-uncensored)

[Download](#download) · [Quick start](#quick-start) · [What is inside](#what-is-inside) · [Models](#models-that-run-well) · [Build from source](#build-from-source) · [Credits &amp; license](#credits--license)

</div>

> **About this fork.** PNY Assistant is a rebranded fork of [Locally Uncensored](https://github.com/PurpleDoubleD/locally-uncensored) (AGPL-3.0) by PurpleDoubleD, based on upstream v3.1.8. It adds an auto-router, free cloud model presets, a multilingual voice input and the PNYdive computer-control HUD, all under the PNY name. It is not affiliated with or endorsed by the upstream authors. See [Credits & license](#credits--license).

---

## Overview

PNY Assistant is a free, open-source desktop app that puts a complete local AI workspace in **one window**: chat, a coding agent, image and video generation, voice, and computer control.

- **No Docker, no terminal, no config files.** Install it, pick a model, start creating.
- **Local-first.** In local mode, chat, agent runs, and image and video generation run on your own hardware. After the model download, they work without an internet connection.
- **No account needed.** Cloud models are optional and use your own API keys (OpenRouter, Groq, OpenCode Zen, OpenAI, Anthropic — or any OpenAI-compatible endpoint).
- **Free and open source.** Licensed under AGPL-3.0. The full source is in this repository.

**Who it is for:** anyone who wants local AI without plumbing — from a first try to daily use — and anyone who wants their data to stay on their own PC.

## Download

Take the latest build from the [**Releases page**](https://github.com/ahmadAI900/pny-assistant/releases/latest).

| Platform | File | Notes |
|----------|------|-------|
| **Windows 10 / 11 (64-bit)** | [`PNY-Assistant_0.1.0_x64-setup.exe`](https://github.com/ahmadAI900/pny-assistant/releases/download/v0.1.0/PNY-Assistant_0.1.0_x64-setup.exe) | **Recommended.** NSIS installer; per-user or all-users install. |
| **Windows 10 / 11 (64-bit)** | [`PNY-Assistant_0.1.0_x64_en-US.msi`](https://github.com/ahmadAI900/pny-assistant/releases/download/v0.1.0/PNY-Assistant_0.1.0_x64_en-US.msi) | MSI package for system-wide installs and managed machines. |

`SHA256SUMS.txt` is attached to every release. Check your download before running it:

```powershell
Get-FileHash .\PNY-Assistant_0.1.0_x64-setup.exe -Algorithm SHA256
```

> **Other platforms.** This release ships Windows installers only. The codebase also targets Linux and macOS — [build from source](#build-from-source) if you want to run it there. Android is not part of this fork's release cycle.

### Installation

1. **Download** the installer from the [latest release](https://github.com/ahmadAI900/pny-assistant/releases/latest).
2. **Run it.** Windows shows *"Windows protected your PC"* (SmartScreen) because the installer is not code-signed yet. Click **More info** → **Run anyway**. Confirm the SHA-256 against `SHA256SUMS.txt` if you want to be sure.
3. **First launch.** A setup wizard looks for an AI engine already on your machine (Ollama, LM Studio, and ten others) and installs one in one click if there is none. It does the same for ComfyUI, which draws images and video.
4. **Pick a model.** The model manager marks which models fit your hardware and downloads them in one click.
5. **Start creating.** Chat, Create, Code, Agent and PNYdive are tabs in the same window, sharing the same models.

Updates are manual in this fork: grab the next installer from [Releases](https://github.com/ahmadAI900/pny-assistant/releases). Your chats, models and settings carry over.

## Requirements

| | Minimum | Comfortable |
|---|---|---|
| **OS** | Windows 10 / 11 (64-bit), WebView2 (the installer adds it if missing) | Windows 11 |
| **RAM** | 8 GB (chat with a 3B model, CPU or GPU) | 16 GB+ |
| **GPU for chat** | Any Vulkan-capable GPU, or CPU | NVIDIA / AMD / Intel GPU with 6–8 GB VRAM for an 8B model |
| **GPU for images** | 6 GB VRAM (SDXL, FLUX schnell) | 10–12 GB VRAM |
| **GPU for video** | 6–8 GB VRAM (AnimateDiff Lightning, FramePack F1) | 12 GB+ VRAM (Wan, HunyuanVideo, LTX) |
| **Disk** | ~2 GB for the app | 50 GB+ for a few models |
| **For building from source** | Node.js 22+, Rust stable, VS Build Tools 2022 (C++ workload), Git | CMake + Vulkan SDK for the engine sidecar |

The model manager marks what fits your hardware **before** you download, and the auto-router keeps only what fits in VRAM loaded at a time.

## Quick start

1. **Install** with the setup file above.
2. **Pick a model** in the model manager — or add your own provider key in *Settings → Providers* to use free cloud models (OpenRouter, Groq, OpenCode Zen).
3. **Create.** Type in Chat, switch to Create for images and video, or open Code / Agent for coding tasks. With the auto-router on **Auto**, PNY picks the right model per task and swaps it in and out of VRAM for you.

## What is inside

**Chat.** Local models that answer directly, without refusals, next to mainstream ones in the same menu. Thinking is shown while it happens, with an effort control on models that offer one. Upload an image and ask about it (vision models), chat with your own documents through a local index, talk instead of typing, keep a memory across conversations, switch personas, and import ChatGPT, Claude or Gemini exports. Long conversations fold older turns into a summary instead of running out of room.

**Create.** Images and video on your own GPU through a ComfyUI that the app installs, starts, repairs and updates for you. No node graphs. Lanes: text to image, edit and image to image with a mask for inpainting, remove background, video, animate an image, extend a clip, motion control, talking character, music, 3D models, and Character Studio, which trains a character LoRA on your own card. A LoRA picker with a stack and strength sliders reads your folder live, and everything you make lands in the gallery.

**Code.** A coding agent that builds a map of the repo, edits only the lines you asked for, shows the diff before it applies anything, runs your tests and reads the failures, and carries typed git tools plus per-project rules in a `.pnyrules` file. Ask, Plan and Bypass modes per conversation, a file explorer with preview, and one workspace per project. *Settings → Voice & Remote → Local API* puts every local model behind one OpenAI-compatible address with a token, so your other coding tools can use the same machine.

**Agent.** Web search and fetch, reading and writing files, a shell, code execution, screenshots, image and video generation, and your own MCP servers on top. Long jobs run in background agents while you keep working. Every tool call passes a permission gate you control, and a read-only run stays read-only.

**Voice (Beta).** A spoken conversation with the chat model you picked. Speech recognition, the voice and turn-taking run on your own machine. You can interrupt an answer by speaking, the model can use agent tools under the same permissions, and you decide whether those tools reach your workspace folder or the whole computer. [VOICE.md](VOICE.md) has the setup and measurements.

**PNYdive — computer control (Beta).** A HUD session that looks at the screen and uses the mouse and keyboard in apps you approve. It starts only after a consent dialog, asks once per session, and never touches terminals, password managers or password fields; anything that sends, buys or deletes needs your click. Pick a hosted brain (OpenRouter or OpenCode Zen) or a local vision model through Ollama. Integrated in the PNYdive tab — see [COMPUTER-CONTROL.md](COMPUTER-CONTROL.md) for the safety rules.

**Everywhere.** Reach the app from your phone over your LAN or a Cloudflare tunnel, paired by QR code and passcode (off until you turn it on, with connected devices listed). Compare two models side by side and benchmark them on your own hardware for speed, cost and correctness.

### What PNY adds on top of Locally Uncensored

| Area | What PNY changes |
|------|------------------|
| **Auto-router + model manager** | Classifies each request (chat, code, vision, agent), picks the best model that fits your VRAM, swaps models in and out, pins an always-on model in VRAM, and shows *why this model* was chosen. A rate-limited model (429) gets a cooldown so the next send falls back to another free or local model. |
| **Providers + API keys** | OpenRouter, Groq and OpenCode Zen presets with **free models marked and prioritised** in the picker, alongside OpenAI, Anthropic and any OpenAI-compatible endpoint. Keys live in the OS keychain; star your favourites. |
| **PNYdive (Beta)** | A vendored fork of DeskDive v0.3.0 as a native HUD session, started and stopped from the app, with local (Ollama + Qwen3-VL) or hosted (OpenRouter / OpenCode Zen) brains. |
| **Multilingual voice input** | The voice loop uses the multilingual faster-whisper model with automatic language detection (English, Urdu and Hindi work), more STT threads, and a lower VAD threshold for quiet speech. |
| **PNY identity** | New name, icon, installer and window strings throughout, and the hosted “PNY Cloud” label (the underlying service is the upstream LU Cloud). |

## Models that run well

The model manager holds the full catalog and marks what fits your machine. These are good first picks (sizes are approximate).

### Text

| Model | Download | Notes |
|-------|----------|-------|
| Qwen 3.8 27B Uncensored | 18 GB (IQ2_M: 11 GB) | Vision, tools, switchable thinking. The IQ2_M build fits a 12 GB card. |
| Gemma 4 12B Heretic | 7.4 GB (IQ4_XS: ~6 GB) | Vision, a different voice from the Qwen line; the small build suits 8 GB cards. |
| Qwen3-VL 8B Abliterated | 5 GB | Image understanding on an 8 GB card; also the recommended PNYdive vision model. |
| Hermes 3 Llama 3.1 8B | 5 GB | Native tool calling; a strong small model for the agent. |
| Llama 3.1 8B Abliterated | 5 GB | Fast and reliable; the usual first download. |
| Qwen 3.6 35B MoE Abliterated | 24 GB | 35B total with 3B active; vision and agentic coding (needs more than 12 GB VRAM). |

### Image

| Model | VRAM | Notes |
|-------|------|-------|
| Juggernaut XL V9 | 6–8 GB | Photoreal SDXL, the friendliest entry point. |
| DreamShaper XL Turbo V2 | 6–8 GB | Anime and stylised. |
| FLUX.1 schnell or dev | 8–10 GB | Fast, or slower and better. |
| FLUX 2 Klein 4B | 8–10 GB | Quick and new. |
| Z-Image Turbo | 10–16 GB | Unfiltered. |
| Qwen-Image 2.1 | 16–24 GB | Generates and edits in one model; research license, non-commercial. |

### Video

| Model | VRAM | Notes |
|-------|------|-------|
| AnimateDiff Lightning | 6–8 GB | Four-step animation, the cheapest way in. |
| FramePack F1 | 6–8 GB | Image to video on a small card. |
| Wan 2.1 1.3B | 8–10 GB | Light text to video. |
| Wan 2.1 14B FP8 | 12+ GB | The quality step up. |
| Wan 2.2 TI2V 5B | 12+ GB | Image and text to video in one model. |
| HunyuanVideo 1.5 FP8 | 12+ GB | Strong frame-to-frame consistency. |
| LTX Video 2.3 22B FP8 | 16+ GB | The newest LTX. |

Music runs on ACE Step 1.5 Turbo at 6–8 GB, and Talking Character on Wan 2.2 S2V from 10–12 GB.

## Bring your own engine & providers

If you already run a local engine, the app finds it and lists it instead of installing a second one. It detects twelve of them: **Ollama, LM Studio, Jan, GPT4All, KoboldCpp, llama.cpp, vLLM, LocalAI, text-generation-webui, TabbyAPI, Aphrodite and SGLang**. It also ships its own PNY Engine (a llama.cpp `llama-server` sidecar) for machines that have none.

Cloud providers are optional and use your own keys:

| Provider | Notes |
|----------|-------|
| **OpenRouter** | Free models marked with a Free badge; pricing read live from the provider. |
| **Groq** | Free tier; non-chat models (whisper, TTS) filtered out of the picker. |
| **OpenCode Zen** | Free models included; preset with a search box in *Add provider*. |
| **OpenAI / Anthropic** | Standard paid models. |
| **Any OpenAI-compatible API** | Paste the base URL and key. |

## FAQ

**Is it really free and offline?**
Yes. AGPL-3.0, no account, no usage limits in local mode. After the model download, chat, agent runs and image/video generation work without a connection. The app has no analytics kit and sends no crash reports. Optional hosted cloud (labelled “PNY Cloud” in the app) is the upstream LU Cloud service: it needs an account and is paid; local mode stays free.

**What does “uncensored” mean?**
Abliterated models have the trained-in refusal behaviour reduced from the weights, so they answer directly instead of being jailbroken per prompt. The model manager offers them next to mainstream models — you choose what to download.

**What hardware do I need?**
See [Requirements](#requirements). Chat runs a 3B model on 8 GB of RAM with no GPU, and an 8B model comfortably on a 6 GB card. Images start at 6–8 GB VRAM, video at 6–8 GB (AnimateDiff Lightning, FramePack F1) and 12 GB+ for Wan/Hunyuan. Chat runs on NVIDIA, AMD and Intel cards through the Vulkan build of the PNY Engine.

**Why does Windows SmartScreen warn me?**
The installer is not code-signed yet. SmartScreen trusts unknown publishers with zero reputation. Check the SHA-256 against `SHA256SUMS.txt` from the release, then click **More info → Run anyway**. Some antivirus engines also flag unsigned NSIS installers that download other binaries (Ollama, ComfyUI, models) — this is a heuristic false positive. Better still: [build it yourself](#build-from-source).

**Does it update itself?**
Not in this fork. Auto-update endpoints are not configured, so grab new installers from [Releases](https://github.com/ahmadAI900/pny-assistant/releases). Your data is kept on install.

**Can I run it on a Linux server without a screen?**
PNY is a desktop app with a window; it needs a graphical session (desktop, VNC or RDP). For other machines on your network, *Settings → Voice & Remote → Local API* exposes every running local model on an OpenAI-compatible address (port 8129, token required), and Remote Access lets you use the full window from another device.

**Where do I report bugs or ask for features?**
Open an [issue](https://github.com/ahmadAI900/pny-assistant/issues) in this repository. If the problem is in the upstream Locally Uncensored code and not PNY-specific, you can also report it [upstream](https://github.com/PurpleDoubleD/locally-uncensored/issues).

**macOS, Linux, Android?**
This release ships Windows installers only. The source includes build configs for Linux and macOS (and the upstream project publishes those platforms); build from source for now.

## Build from source

### Prerequisites

- **Node.js 22+** and npm
- **Rust stable** via [rustup](https://rustup.rs/) with the MSVC toolchain on Windows
- **Visual Studio Build Tools 2022** with the *Desktop development with C++* workload
- **WebView2** runtime (preinstalled on Windows 10/11)
- **Git**
- Optional: **CMake** and the **Vulkan SDK** if you rebuild the llama.cpp sidecar

### Steps

```bash
git clone https://github.com/ahmadAI900/pny-assistant.git
cd pny-assistant
npm install

npm run dev          # browser dev mode at http://localhost:5273
npm run tauri:dev    # full desktop dev (React + Rust)
npm run tauri:build  # Windows installers + binaries -> src-tauri/target/release/bundle/
```

Prebuilt Windows sidecar binaries live in `src-tauri/bin/` (the engine server, vector tool and PNYdive). To rebuild the engine yourself, run `scripts/build-llama.sh` (see [CONTRIBUTING.md](CONTRIBUTING.md)).

### Checks

```bash
npm run typecheck    # TypeScript
npm run lint         # ESLint
npm test             # unit tests (Vitest)
npm run build        # production frontend build
```

Pull requests and pushes to `main` run typecheck, lint and the frontend build in GitHub Actions ([`.github/workflows/checks.yml`](.github/workflows/checks.yml)).

### Tech stack

Tauri v2 with a Rust backend · React 19 · TypeScript · Tailwind CSS 4 · Vite 8 · ComfyUI for images and video · faster-whisper for speech to text · Piper and Pocket TTS for voices · Pipecat for the voice loop · llama.cpp (`PNY Engine`) for local chat.

## Credits & license

- **PNY Assistant** is a fork of [**Locally Uncensored**](https://github.com/PurpleDoubleD/locally-uncensored) by PurpleDoubleD, used under the GNU Affero General Public License v3.0. Base: upstream **v3.1.8**. All changes in this fork are released under the same license.
- **PNYdive** vendors a fork of [DeskDive](https://github.com/lymvista/DeskDive) v0.3.0 (`2512eef`), used under its MIT / Apache-2.0 licenses. The fork notice is in `vendor/pny-dive/NOTICE`.
- **Third-party notices** are in [`third-party/`](third-party/).
- The hosted cloud offering (shown as “PNY Cloud” in the app) is the upstream **LU Cloud** service at lu-labs.ai; it is not operated by this fork.

**License: [AGPL-3.0-only](LICENSE).** You may use, modify and redistribute this software, including commercially, under the AGPL terms: keep the license and copyright notices, and if you distribute the app or run a modified version as a network service, make the corresponding source available to users. The software comes with **no warranty**.

PNY Assistant is not affiliated with or endorsed by the Locally Uncensored authors or LU Labs.

---

<div align="center">

[Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Voice guide](VOICE.md) · [Computer control](COMPUTER-CONTROL.md) · [Code of Conduct](CODE_OF_CONDUCT.md) · [Issues](https://github.com/ahmadAI900/pny-assistant/issues)

**In local mode your data stays on your machine.**

</div>
