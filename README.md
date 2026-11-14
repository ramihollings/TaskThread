<div align="center">

<img src="src/assets/taskthread-logo.png" alt="Task Thread Logo" width="128" />

# Task Thread

### **A pocket AI that turns words into finished work.**

**Private on-device intelligence meets cloud power, Model Context Protocol (MCP), and autonomous workflows — crafted in React Native with the Luminous Obsidian design system.**

[![Latest Release](https://img.shields.io/badge/Download-Android%20APKs-FFE5B4?style=for-the-badge&logo=android&logoColor=0A0C10)](https://github.com/ramihollings/TaskThread/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-F4F4F6?style=for-the-badge)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Android%20%7C%20iOS-8A94A6?style=for-the-badge)](#-quick-start--building-from-source)
[![React Native](https://img.shields.io/badge/React%20Native-0.82.1-61DAFB?style=for-the-badge&logo=react&logoColor=0A0C10)](https://reactnative.dev)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-22C55E?style=for-the-badge)](https://github.com/ramihollings/TaskThread/pulls)

<br />

<img src="doc/screenshots/thread-avatar-showcase.jpg" alt="The Thread Procedural Avatar & Customization Showcase" width="760" />

<sub><b>"The Thread" Procedural Avatar Engine</b> — Real-time 60fps 3D parametric torus knot projection with depth-shaded interwoven strands, radial floor bloom, and live physical customization (Density, Pattern, Dimension, Motion, and Geometry).</sub>

</div>

---

## ✨ Overview

Most mobile AI apps force a compromise: either every prompt leaves your phone for someone else's cloud, or you're limited to a basic offline chat box that can't take action.

**Task Thread** bridges both worlds in an open-source, privacy-first mobile workspace:

- **🔒 Private by Default (On-Device GGUF Inference)** — Download and run open-weight models (**Gemma, Qwen, Llama, Phi, Ministral, DeepSeek**, and more) directly on your phone via `llama.rn` (`llama.cpp`) with **CPU, GPU (OpenCL / Metal), and Qualcomm Hexagon NPU** acceleration.
- **☁️ Cloud When You Want It (Provider Connect)** — Connect your own API keys for **OpenAI, Anthropic, xAI (Grok), Google Gemini, OpenRouter**, or any custom LAN/self-hosted OpenAI-compatible server (`Ollama`, `LM Studio`, `vLLM`, `llama-server`). Keys are stored exclusively in the hardware-backed device **Keychain**.
- **🧭 Smart Local Router** — Let Task Thread automatically route quick everyday turns to your fast on-device model and escalate complex reasoning or coding tasks to your connected cloud model.
- **🧶 "The Thread" Procedural Avatar & Luminous UI** — A real-time, 60fps procedural torus-knot assistant indicator driven by `react-native-reanimated` worklets and `react-native-svg` that reacts organically to voice amplitude and AI states (`IDLE`, `LISTENING`, `THINKING`, `SPEAKING`).
- **🔌 Model Context Protocol (MCP) & Composio** — Connect remote **MCP servers** over Streamable HTTP (with OAuth 2.1 + PKCE or Bearer tokens) and **Composio** toolkits (**Gmail, Google Calendar, GitHub, Slack, Notion**) directly into your chat agent loop.
- **🌐 On-Device JS Sandbox & Headless Browser Tools** — Execute isolated JavaScript (`run_javascript`) under a strict Content-Security-Policy and navigate/extract live web pages (`browser_navigate`, `browser_click`, `browser_type`, `browser_extract`) with untrusted-output prompt-injection guards.
- **🗣️ Neural Voice & Semantic Memory** — Speak naturally with on-device **Whisper.cpp** speech-to-text (`whisper.rn`), listen with offline neural text-to-speech (**Kokoro, Supertonic, Kitten**, or system voices), and build persistent on-device memories in **WatermelonDB**.

---

## 📱 Screenshots

<div align="center">
  <img src="doc/screenshots/chat.jpg" alt="On-device chat with live token stats" width="260" />
  <img src="doc/screenshots/models.jpg" alt="Model manager downloading GGUF models" width="260" />
  <img src="doc/screenshots/drawer.jpg" alt="Navigation drawer and session history" width="260" />
</div>

<div align="center">
  <sub><b>Left:</b> Chat screen with live token/sec telemetry · <b>Center:</b> Built-in Hugging Face GGUF model manager · <b>Right:</b> Session & workspace drawer</sub>
</div>

<br />

<div align="center">
  <img src="doc/screenshots/onboarding.jpg" alt="Guided onboarding and Thread matching" width="260" />
  <img src="doc/screenshots/privacy.jpg" alt="Privacy by default" width="260" />
  <img src="doc/screenshots/about.jpg" alt="About screen and build diagnostics" width="260" />
</div>

<div align="center">
  <sub><b>Left:</b> Guided Thread persona matching · <b>Center:</b> Transparent privacy architecture · <b>Right:</b> Build info & startup diagnostics</sub>
</div>

---

## 🧶 "The Thread" Procedural Avatar & Design Language

Task Thread's visual identity is built around **Luminous Obsidian** (`#0A0C10` deep matte charcoal, `rgba(24, 28, 36, 0.75)` translucent cards, `1px` `rgba(255, 255, 255, 0.10)` hairline borders, and `#FFE5B4` warm champagne accents) and **`<ThreadAvatar />`** (`src/components/ThreadAvatar/`).

Instead of static video loops or heavy Lottie files, `<ThreadAvatar />` projects a 3D multi-strand **Torus Knot** onto 2D SVG paths on the UI thread at 60fps:

$$\begin{aligned}
r(t) &= R_{\text{base}} + \bigl(R_{\text{tube}} + \tfrac{1}{2}W(t)\bigr)\cos(q\cdot t + 2\delta_s - \tau) \\
x(t) &= c_x + r(t)\cos\bigl(p\cdot t + \delta_s + 0.5\tau\bigr) + W(t)\sin(3t) \\
y(t) &= c_y + r(t)\sin\bigl(p\cdot t + \delta_s + 0.5\tau\bigr) + W(t)\cos(2t)
\end{aligned}$$

### User-Customizable Physical Parameters
Tapping or long-pressing the avatar opens **`<ThreadCustomizationSheet />`** with a live interactive preview and persistent `AsyncStorage` state:

| Parameter | Range / Options | Visual Effect |
| :--- | :--- | :--- |
| **The Density** | `4` – `24` strands (Default: `12`) | Controls the number of interwoven parallel `<Path>` strands with 3D over/under luminance shading. |
| **The Pattern** | `SOLID` · `DASHED` · `DATA_STREAM` · `BRAIDED` | Animates `strokeDashoffset` pulses along sleek dark carbon carrier tracks. |
| **The Dimension** | `GLOWING_FIBERS` · `ORIGAMI_RIBBON` | Switches between luminous rounded filaments with halo bloom and wide, bevel-shaded geometric origami ribbons. |
| **The Motion** | `0.00` – `1.00` (Default: `0.12`) | Scales organic wave distortion (`dynamicChaos = motionChaos + audioAmplitude * 0.45`). |
| **The Geometry** | `3:5 Signature` · `2:3 Trefoil` · `4:7 Star` | Configures the $(p, q)$ torus-knot symmetry lobes and twists. |

---

## 📦 Two Android APK Flavors: Play Store vs. Sideload

Task Thread builds two distinct Android distribution flavors from the same codebase so it complies strictly with Google Play policies while offering full autonomous phone control for power users who sideload:

| Feature / Capability | **Play Store Edition (`prodRelease`)** | **Sideload Edition (`sideloadRelease`)** |
| :--- | :--- | :--- |
| **Application ID** | `com.taskthread.app` | `com.taskthread.app.sideload` |
| **APK Filename** | `taskthread-app-release.apk` | `taskthread-app-sideload.apk` |
| **Side-by-Side Install** | Yes | Yes (separate package namespace) |
| **On-Device GGUF + Cloud AI** | ✅ Included | ✅ Included |
| **JS Sandbox & Browser Tools** | ✅ Included | ✅ Included |
| **Routines & Pinned Spaces** | ✅ Included | ✅ Included |
| **MCP Client (`mcp_*` tools)** | ✅ Included (Play Billing add-on) | ✅ **Auto-Unlocked out of the box** |
| **Autonomous Phone Agent** | ❌ Stripped at compile time (Play policy) | ✅ **Included** (`TaskThreadAutomationService` accessibility observe→act loop with mid-run approval cards & banking app deny-list) |

---

## 🏗️ Architecture

```
┌───────────────────────────────────────────────────────────────────────────┐
│  React Native UI & Luminous Obsidian Theme (src/screens, src/components)  │
│  • ChatScreen, ThreadAvatar (Reanimated UI Worklets), Spaces, Routines    │
├───────────────────────────────────────────────────────────────────────────┤
│  Agent Runner & Tool Dispatch (src/services/agent, src/services/talents)  │
│  • Built-in Talents: web_search, read_url, calculate, datetime            │
│  • On-Device Sandbox: run_javascript (CSP-locked WebView)                 │
│  • Headless Browser: browser_navigate / click / type / extract            │
│  • Dynamic Tools: MCP Client (mcp_*) & Composio (composio_*)              │
│  • Sideload Lane (__PHONE_AGENT__): PhoneAgentSession observe→act loop    │
├───────────────────────────────────────────────────────────────────────────┤
│  State & Persistence (src/store, src/database)                            │
│  • MobX Stores + WatermelonDB (Sessions, Messages, Semantic Memories)     │
│  • Hardware Keychain (API keys, OAuth tokens, MCP & Composio secrets)     │
├───────────────────────────────────────────────────────────────────────────┤
│  Native Bridges & Inference Engines (JSI / TurboModules)                  │
│  • LLM: llama.rn (llama.cpp GGUF — CPU / OpenCL GPU / Hexagon NPU / Metal)│
│  • Speech: whisper.rn (STT) + ONNX Runtime (Kokoro / Supertonic / Kitten) │
└───────────────────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start & Building from Source

### Prerequisites
- **Node.js** `>= 22.21.0` (see `.nvmrc`)
- **Yarn** `1.22.22` (`corepack enable`)
- **JDK 17+**
- **Android SDK** (`platform-36`, `build-tools 36.0.0`, **NDK `27.3.13750724`**, `CMake 3.22.1`)

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/ramihollings/TaskThread.git
cd TaskThread
yarn install
```

### 2. Run in Development

```bash
# Start Metro bundler
yarn start

# Launch Play Store flavor in debug mode on a connected Android device/emulator
yarn android
```

### 3. Build Release Artifacts

First configure build-only signing inputs and the next version code using [Android release validation](docs/android-release-validation.md). Release builds fail without them; never put signing passwords in app `.env`. Use `yarn build:android:release` for the prod Google Play AAB.

**Standard Release APK (`com.taskthread.app`):**
```bash
cd android
./gradlew assembleProdRelease
# Output: android/app/build/outputs/apk/prod/release/app-prod-release.apk
```

**Sideload Release APK with Phone Agent & Unlocked MCP (`com.taskthread.app.sideload`):**
```bash
cd android
./gradlew assembleSideloadRelease
# Output: android/app/build/outputs/apk/sideload/release/app-sideload-release.apk
```

> **Edition isolation:** bundle flags derive from each concrete variant and are tracked by Gradle. Leave `PHONE_AGENT_BUILD` unset for combined builds. The manual release workflow verifies artifacts before offering them for review; it does not publish automatically.

### 4. Quality Gates & Tests

```bash
# TypeScript typecheck
yarn typecheck

# Full Jest test suite (350+ suites / 4,900+ unit & integration tests)
yarn test

# ESLint & locale validation
yarn lint
yarn l10n:validate
```

---

## 🛡️ Security & Privacy Design

1. **Zero Silent Telemetry**: On-device inference runs completely offline. Cloud requests occur only when you explicitly select a cloud provider or enable cloud tools.
2. **Hardware Keychain Storage**: Provider API keys, OAuth refresh tokens, Composio keys, and MCP server credentials are stored in the OS Keychain (`react-native-keychain`)—never in plaintext `AsyncStorage`.
3. **Prompt-Injection Boundaries (`wrapUntrusted`)**: All external content returned by `read_url`, `browser_extract`, `composio_*`, and `mcp_*` tools is wrapped in nonce-delimited untrusted-data markers before entering the model context.
4. **Hard Safety Guards on Phone Agent**: In the sideload flavor, banking and payment package IDs are hard-blocked at the session layer, password fields are never echoed to logs, and irreversible actions pause for explicit user approval (`ask_approval` / `ask_choice`).

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!
1. Fork the repository (`https://github.com/ramihollings/TaskThread/fork`)
2. Create a feature branch (`git checkout -b feat/your-feature`)
3. Commit using Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`)
4. Run `yarn typecheck && yarn test` and open a Pull Request.

---

## 📄 License & Attribution

Released under the [MIT License](LICENSE). See [ATTRIBUTION.md](ATTRIBUTION.md) for third-party open-source credits.

<div align="center">
  <sub>Built with ❤️ for the open-source local AI community. Star ⭐ the repo if Task Thread helps you get work done!</sub>
</div>
