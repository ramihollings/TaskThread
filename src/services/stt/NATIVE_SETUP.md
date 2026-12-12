# Voice input (STT) — native setup record

Workstream 3, 2026-11-08. On-device Whisper is the shipped path; cloud
STT is the fallback when the model cannot be used.

## Packages (verified on npm, installed with `--legacy-peer-deps`)

The `--legacy-peer-deps` flag works around a PRE-EXISTING peer conflict
unrelated to this workstream (`@dr.pogodin/react-native-fs` pulls
`react-native-windows@0.80.0-preview.3`, which peers on
`react-native@^0.80.0`, while the app uses `react-native@0.82.1`).

| Package | Version | Purpose |
|---|---|---|
| `whisper.rn` | 0.7.4 (latest; 2026-08-27) | whisper.cpp bindings: `initWhisper`, `WhisperContext.transcribeData`, `AudioPcmStreamAdapter` |
| `@fugood/react-native-audio-pcm-stream` | 1.1.4 (latest) | Mic PCM stream feeding the whisper adapter (16 kHz mono int16) |
| `react-native-nitro-sound` | 0.2.20 (latest) | Cloud-path recorder (AAC/.m4a) and an independently owned local meeting player. Chosen over `react-native-audio-recorder-player@4.5.0`, which npm reports as deprecated in favour of this package. Requires `react-native-nitro-modules` (already present, 0.37.1). |

Notes from verifying the installed 0.7.4 sources (the npm README is
stale — crawled 2025-07-29 — and documents a `transcribeRealtime` API
that no longer exists on `WhisperContext`):

- Realtime in 0.7.4 is `RealtimeTranscriber`, which needs a VAD model
  and slice-flush handling. This workstream does NOT use it: tap-to-talk
  is record-then-transcribe via `AudioPcmStreamAdapter` +
  `transcribeData(float32)` (see `src/services/stt/whisperEngine.ts`).
- The adapter's peer is `@fugood/react-native-audio-pcm-stream`;
  whisper.rn itself has no native peer deps beyond `safe-buffer`.

## Android (final Gradle build must verify)

- `android/app/src/main/AndroidManifest.xml`: `RECORD_AUDIO` added.
- `android/app/proguard-rules.pro`: `-keep class com.rnwhisper.**`.
- NDK: whisper.rn recommends NDK 24.0.8215888+ for source builds; the
  project already uses NDK 27.3.13750724, which satisfies it. Android
  uses whisper.rn's pre-built libraries by default.
- minSdk 24, compileSdk 36 — no change needed.

## iOS

- `ios/TaskThread/Info.plist`: `NSMicrophoneUsageDescription` added.
- No pod install run here (no macOS toolchain in this environment);
  run `npx pod-install` before the next iOS build.

## Speech packs

Task Thread downloads the selected pack on demand. All six packs run locally.
New installations default to Fast English (`tiny.en`). Existing selections and
verified downloads stay in place. Precision packs require an explicit choice.

| Tier | English | Multilingual | Download per pack | Best for |
|---|---|---|---|---|
| Fast | `tiny.en` | `tiny` | 78 MB | Quick dictation |
| Detail | `base.en` | `base` | 148 MB | Everyday notes and meetings |
| Precision | `small.en-q5_1` | `small-q5_1` | 190 MB | Detailed conversations on devices with more memory |

Precision uses quantized Whisper Small (Q5_1). It can use more memory and take
longer to transcribe. Try a short sample first to check speed and accuracy.

[`speechPacks.ts`](speechPacks.ts) pins all six files to one revision of
`ggerganov/whisper.cpp` and lists the exact byte counts and SHA-256 digests.
The engine checks both before installing each file under `stt/` in the app's
documents directory. No weights ship in the app. No VAD model is required.

## What the final Gradle APK build must still prove (not verifiable here)

- Native compilation/linking of whisper.rn, the PCM-stream module, and
  react-native-nitro-sound.
- On-device mic capture, transcription latency/quality, and the
  RECORD_AUDIO runtime prompt flow.
- Cloud fallback end-to-end against a real provider
  (`POST {server}/audio/transcriptions`, `whisper-1`).

## Shared speech settings

`STTStore` saves the pack and language. The shared engine blocks changes during
recording, transcription and downloads. Detailed file transcription returns
native timestamps. `transcribeFile` retains its string API. See the
[meeting capture guide](../meetings/README.md) for review and playback.
