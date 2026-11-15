/**
 * Speech-to-text constants.
 *
 * On-device model: Whisper `tiny.en` (English-only, ~75 MB) from the
 * official whisper.cpp HuggingFace repo. It is downloaded on demand into
 * the app's documents directory — never bundled in the APK. `tiny.en` is
 * the smallest model that still transcribes short chat utterances
 * reliably; larger models can be added later without changing the engine
 * (same ggml file, same `initWhisper` call).
 */

import {Platform} from 'react-native';

/** Whisper model file downloaded on demand. */
export const WHISPER_MODEL_FILENAME = 'ggml-tiny.en.bin';

/** Official whisper.cpp model host. The file is ~75 MB. */
export const WHISPER_MODEL_URL =
  'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-tiny.en.bin';

/** Verified against this revision's Hugging Face LFS size and SHA-256. */
export const WHISPER_MODEL_BYTES = 77_704_715;
export const WHISPER_MODEL_SHA256 =
  '921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f';

/** Approximate model size in bytes, shown in download UI. */
export const WHISPER_MODEL_ESTIMATED_BYTES = 75_000_000;

/** Subdirectory of the app documents dir holding STT files. */
export const STT_SUBDIR = 'stt';

/** PCM capture sample rate (Hz). Whisper expects 16 kHz mono. */
export const STT_SAMPLE_RATE_HZ = 16000;

/** Longest single capture before the mic auto-stops (2 minutes). */
export const STT_MAX_RECORDING_MS = 120_000;

/** Shortest capture worth transcribing; shorter is treated as no speech. */
export const STT_MIN_RECORDING_MS = 400;

/** Language passed to Whisper. `en` matches the `tiny.en` model. */
export const STT_LANGUAGE = 'en';

/**
 * Cloud fallback: OpenAI-compatible audio-transcription endpoint.
 * The model id here is the transcription model name for that endpoint —
 * not a chat model id (chat models always resolve via GET /v1/models and
 * are never hard-coded). Only used when on-device Whisper is unavailable
 * and the user has a connected cloud provider.
 */
export const CLOUD_STT_MODEL = 'whisper-1';
export const CLOUD_STT_PATH = '/audio/transcriptions';

/** File the cloud path records to (AAC in an .m4a container). */
export const CLOUD_RECORDING_FILENAME = 'recording.m4a';

/** Root directory for STT files on this platform. */
export function getSttDir(documentDirectoryPath: string): string {
  return `${documentDirectoryPath}/${STT_SUBDIR}`;
}

/** Full on-disk path of the downloaded Whisper model file. */
export function getWhisperModelPath(documentDirectoryPath: string): string {
  return `${getSttDir(documentDirectoryPath)}/${WHISPER_MODEL_FILENAME}`;
}

/** iOS audio settings for the cloud-path recorder (AAC). */
export const CLOUD_RECORDER_AUDIO_SET_IOS = {
  AVFormatIDKeyIOS: 'aac' as const,
  AVNumberOfChannelsKeyIOS: 1,
  AVEncoderAudioQualityKeyIOS: 64, // medium
};

/**
 * Android audio settings for the cloud-path recorder.
 * Numeric values follow MediaRecorder: AudioSource MIC=1,
 * OutputFormat MPEG_4=2, AudioEncoder AAC=3.
 */
export const CLOUD_RECORDER_AUDIO_SET_ANDROID = {
  AudioSourceAndroid: 1,
  OutputFormatAndroid: 2,
  AudioEncoderAndroid: 3,
};

export const CLOUD_RECORDER_AUDIO_SET =
  Platform.OS === 'ios'
    ? CLOUD_RECORDER_AUDIO_SET_IOS
    : CLOUD_RECORDER_AUDIO_SET_ANDROID;
