/**
 * Speech-to-text (voice input) — types.
 *
 * Voice input completes the TTS half: the user speaks, the speech is
 * transcribed, and the transcription lands in the chat input exactly as if
 * typed. Sending then goes through the ordinary `onSendPress` path, so the
 * reply is auto-spoken by the existing TTS auto-speak path when enabled —
 * no separate spoken-reply plumbing exists or is needed here.
 */

/** Which transcription backend produced (or will produce) the text. */
export type SttSource = 'on-device' | 'cloud';

/** User preference for which backend to use. `auto` prefers on-device. */
export type SttSourcePreference = 'auto' | 'on-device' | 'cloud';

/**
 * Voice-input state machine. Only one state at a time; `error` carries the
 * failure in `SttStatus.error` and returns to `idle` on dismiss.
 *
 * - `idle`: nothing happening.
 * - `requesting-permission`: mic permission prompt is up / being checked.
 * - `downloading-model`: the on-device Whisper model is downloading.
 * - `listening`: mic is open, audio is being captured.
 * - `transcribing`: capture stopped, transcription is running.
 * - `error`: something failed; see `SttError.kind`.
 */
export type SttState =
  | 'idle'
  | 'requesting-permission'
  | 'downloading-model'
  | 'listening'
  | 'transcribing'
  | 'error';

/** Machine-readable failure reasons, surfaced in plain language in the UI. */
export type SttErrorKind =
  | 'cloud-consent-required'
  | 'permission-denied'
  | 'permission-blocked'
  | 'no-model'
  | 'no-provider'
  | 'no-network'
  | 'no-speech'
  | 'transcribe-failed'
  | 'init-failed';

export interface SttError {
  kind: SttErrorKind;
  /** Human-readable detail for logs; the UI uses localised strings. */
  message: string;
}

/** Lifecycle of the on-device Whisper model file on disk. */
export type WhisperModelState =
  'unknown' | 'not-installed' | 'downloading' | 'ready' | 'error';

/** Snapshot of voice-input status for the UI. */
export interface SttStatus {
  state: SttState;
  /** Backend in use for the current/last capture, null when none yet. */
  source: SttSource | null;
  error: SttError | null;
  modelState: WhisperModelState;
  /** 0..1 while the Whisper model is downloading. */
  modelProgress: number;
}
