import {
  assertContentNetworkAllowed,
  registerContentRequest,
} from '../../../privacy/contentPolicy';
import {ttsRuntime} from '../../runtime';
import {getSpeech, getTTSEngine} from '../../speechModule';
import {createEngineStreamingHandle} from '../../streamingHandle';
import type {Engine, StreamingHandle, Voice} from '../../types';
import {getSystemVoices} from './voices';

/**
 * Thin wrapper around the OS native TTS path exposed by
 * `@pocketpalai/react-native-speech`. Always available on iOS 13+ / Android 8+.
 */
export class SystemEngine implements Engine {
  readonly id = 'system' as const;
  private disposePolicy: () => void = () => undefined;

  async isInstalled(): Promise<boolean> {
    return true;
  }

  getVoices(): Promise<Voice[]> {
    return getSystemVoices();
  }

  /**
   * The fork still requires `Speech.initialize({engine: OS_NATIVE})` when
   * switching from a neural engine — needed so playback routes through the
   * OS native path instead of staying on the previously-active neural
   * engine. The runtime calls this whenever System becomes the active
   * engine; switching back to a neural engine triggers its own loadInto.
   */
  async loadInto(): Promise<void> {
    await getSpeech().initialize({engine: getTTSEngine().OS_NATIVE});
  }

  async play(text: string, voice: Voice): Promise<void> {
    assertContentNetworkAllowed('System voice (offline status unknown)');
    await ttsRuntime.acquire(this, async () => {
      this.disposePolicy();
      this.disposePolicy = registerContentRequest(
        'System voice (offline status unknown)',
        () => {
          this.disposePolicy();
          if (ttsRuntime.getActiveEngineId() === 'system') {
            void getSpeech()
              .stop()
              .catch(() => undefined);
          }
        },
      );
      try {
        await getSpeech().speak(text, voice.id);
      } catch (error) {
        this.disposePolicy();
        throw error;
      }
    });
  }

  /**
   * Streaming path. The library's stream degrades to roughly per-sentence
   * speaks on OS engine (native `speak()` resolves on dispatch, so the
   * stream's underrun guard fires immediately), but the OS native queue
   * handles the chaining — behavior is equivalent to the prior JS-side
   * `onFinish` loop and we inherit the library's CJK sentence handling.
   */
  playStreaming(voice: Voice, waitFor?: Promise<void>): StreamingHandle {
    assertContentNetworkAllowed('System voice (offline status unknown)');
    return createEngineStreamingHandle(this, voice.id, undefined, waitFor);
  }

  async stop(): Promise<void> {
    this.disposePolicy();
    await getSpeech().stop();
  }
}
