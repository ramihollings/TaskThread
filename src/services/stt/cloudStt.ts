import {
  assertContentNetworkAllowed,
  withContentRequest,
} from '../privacy/contentPolicy';
/**
 * Cloud STT fallback: record to a file, then POST it to the user's
 * already-connected provider's OpenAI-compatible `/audio/transcriptions`
 * endpoint (`whisper-1`).
 *
 * This path is used ONLY when on-device Whisper is unavailable (model not
 * downloaded and the download failed, or the user explicitly chose cloud
 * in settings) and a cloud target exists. The server URL and API key come
 * from the user's own configured server — nothing new is invented, and
 * audio is sent only to that provider.
 *
 * Recording uses react-native-nitro-sound (AAC in .m4a). The on-device
 * path does not use this recorder: whisper.cpp file transcription needs
 * WAV, which the Android MediaRecorder backend cannot produce — that is
 * why on-device capture goes through whisper.rn's PCM stream adapter
 * instead (see whisperEngine.ts).
 */
import {
  CLOUD_RECORDING_FILENAME,
  CLOUD_RECORDER_AUDIO_SET,
  CLOUD_STT_MODEL,
  CLOUD_STT_PATH,
  getSttDir,
} from './constants';
import * as RNFS from '@dr.pogodin/react-native-fs';

export interface CloudRecorder {
  startRecorder: (
    uri?: string,
    audioSets?: Record<string, unknown>,
    meteringEnabled?: boolean,
  ) => Promise<string>;
  stopRecorder: () => Promise<string>;
}

// react-native-nitro-sound is lazy-loaded on demand to avoid eager
// native/JSI initialization during bundle evaluation.
let defaultRecorderInstance: CloudRecorder | null = null;
function getDefaultRecorder(): CloudRecorder {
  if (!defaultRecorderInstance) {
    const soundModule = require('react-native-nitro-sound');
    defaultRecorderInstance = (soundModule.default ??
      soundModule) as unknown as CloudRecorder;
  }
  return defaultRecorderInstance;
}

export interface CloudSttDeps {
  recorder?: CloudRecorder;
  fetchFn?: typeof fetch;
  documentDirectoryPath?: string;
}

export interface CloudSttTarget {
  /** Provider base URL, e.g. https://api.openai.com/v1 */
  serverUrl: string;
  apiKey: string | undefined;
}

/** Start recording for a cloud transcription. Returns the file uri. */
export async function startCloudRecording(
  deps: CloudSttDeps = {},
): Promise<string> {
  assertContentNetworkAllowed('Cloud dictation');
  const recorder = deps.recorder ?? getDefaultRecorder();
  const dir = getSttDir(
    deps.documentDirectoryPath ?? RNFS.DocumentDirectoryPath,
  );
  await RNFS.mkdir(dir, {NSURLIsExcludedFromBackupKey: true});
  const uri = `${dir}/${CLOUD_RECORDING_FILENAME}`;
  assertContentNetworkAllowed('Cloud dictation');
  return recorder.startRecorder(
    uri,
    CLOUD_RECORDER_AUDIO_SET as unknown as Record<string, unknown>,
  );
}

/** Stop the cloud-path recording. Returns the recorded file uri. */
export async function stopCloudRecording(
  deps: CloudSttDeps = {},
): Promise<string> {
  const recorder = deps.recorder ?? getDefaultRecorder();
  return recorder.stopRecorder();
}

/**
 * Transcribe an already-recorded audio file with the provider. Throws on
 * network failure, a non-200 response, or an unparseable body — the
 * caller maps the failure to `SttErrorKind`.
 */
export async function transcribeCloudAudio(
  fileUri: string,
  target: CloudSttTarget,
  deps: CloudSttDeps = {},
): Promise<string> {
  const fetchFn = deps.fetchFn ?? fetch;
  const baseUrl = target.serverUrl.replace(/\/+$/, '');
  const form = new FormData();
  form.append('file', {
    uri: fileUri,
    name: CLOUD_RECORDING_FILENAME,
    type: 'audio/m4a',
  } as unknown as Blob);
  form.append('model', CLOUD_STT_MODEL);

  const headers: Record<string, string> = {};
  if (target.apiKey) {
    headers.Authorization = `Bearer ${target.apiKey}`;
  }
  const response = await withContentRequest('Cloud dictation', signal =>
    fetchFn(`${baseUrl}${CLOUD_STT_PATH}`, {
      signal,
      method: 'POST',
      headers,
      body: form,
    }),
  );
  if (!response.ok) {
    throw new Error(`Cloud transcription failed: HTTP ${response.status}`);
  }
  const body = (await response.json()) as {text?: unknown};
  if (typeof body.text !== 'string') {
    throw new Error('Cloud transcription returned no text');
  }
  return body.text.trim();
}
