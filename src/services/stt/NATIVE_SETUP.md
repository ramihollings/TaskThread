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

## Model files (downloaded on demand, never bundled)

- `ggml-tiny.en.bin` (~75 MB) from
  `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin`
  into the app documents dir under `stt/`, via RNFS `downloadFile`
  with progress (`src/services/stt/whisperEngine.ts`, same pattern as
  the TTS neural engines). First mic tap triggers the download when
  the model is missing; progress uses the existing
  `DownloadProgressCard`.
- No VAD model is downloaded (VAD is not used).

## What the final Gradle APK build must still prove (not verifiable here)

- Native compilation/linking of whisper.rn, the PCM-stream module, and
  react-native-nitro-sound.
- On-device mic capture, transcription latency/quality, and the
  RECORD_AUDIO runtime prompt flow.
- Cloud fallback end-to-end against a real provider
  (`POST {server}/audio/transcriptions`, `whisper-1`).

## Premium workspace update (2026-11-16)

`speechPacks.ts` now owns four verified immutable pack identities (tiny/base,
English/multilingual). Existing tiny.en downloads and preferences migrate without
redownloading. STTStore persists pack and language; the shared engine prevents
reconfiguration while capture/transcription/download owns it. Detailed file
transcription returns native timestamps while `transcribeFile` retains its string
API. Meeting review and the local voice screen are documented in
`../meetings/README.md`. No new speech native dependency was required.
