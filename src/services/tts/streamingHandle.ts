import {
  isContentNetworkAllowed,
  registerContentRequest,
} from '../privacy/contentPolicy';
import type SpeechType from '@pocketpalai/react-native-speech';
import type {SpeechStreamOptions} from '@pocketpalai/react-native-speech';

import {ttsRuntime} from './runtime';
import {getSpeech} from './speechModule';
import type {Engine, StreamingHandle} from './types';

/**
 * Characters we aim to pack into each synthesis batch after the first
 * sentence. 300 matches the library's default and produces natural
 * multi-sentence prosody without pushing latency too high on the
 * second-batch flush.
 */
const STREAM_TARGET_CHARS = 300;

/**
 * Bridges the library's `createSpeechStream` with our `ttsRuntime`
 * engine-swap guard.
 *
 * The library's stream calls `Speech.speak` internally, which doesn't
 * route through `ttsRuntime.acquire` — so we pin the engine once, up
 * front, and hold appends in a queue until the acquire resolves. After
 * that, appends pass straight through. This keeps the per-call
 * acquire-release overhead out of the streaming hot path while still
 * guaranteeing the correct engine is loaded before any audio starts.
 *
 * `waitFor` lets the caller sequence the acquire behind an external
 * promise (e.g. a prior `stop()` so the old `Speech.stop()` completes
 * before any new synthesis starts — prevents the stop flag from
 * accidentally killing the new stream's first sentence).
 */
export function createEngineStreamingHandle(
  engine: Engine,
  voiceId: string,
  options?: Omit<SpeechStreamOptions, 'targetChars' | 'onError'>,
  waitFor?: Promise<void>,
): StreamingHandle {
  // The stream is created INSIDE `acquire` — after `loadInto()` has swapped
  // `Speech.currentEngine` to `engine`. Creating it earlier would bind the
  // stream's internal engine-factory to whichever engine was previously
  // loaded, causing synthesis on the wrong engine.
  let stream: ReturnType<typeof SpeechType.createSpeechStream> | null = null;

  let disposePolicy: () => void = () => undefined;
  let acquired = false;
  let dead = false;
  const pending: string[] = [];

  const ready = (waitFor ?? Promise.resolve())
    .catch(() => {
      // Swallow stop errors — we still want to start the new stream.
    })
    .then(() => {
      // Short-circuit: if cancel() was called while waiting, skip the
      // acquire entirely — avoids loading a 200+ MB engine for nothing.
      if (dead) {
        return;
      }
      return ttsRuntime.acquire(engine, async () => {
        if (dead) {
          return;
        }
        if (engine.id === 'system') {
          disposePolicy = registerContentRequest(
            'System voice (offline status unknown)',
            () => {
              dead = true;
              pending.length = 0;
              void stream?.cancel().catch(() => undefined);
              void getSpeech()
                .stop()
                .catch(() => undefined);
              disposePolicy();
            },
          );
        }
        stream = getSpeech().createSpeechStream(voiceId, {
          targetChars: STREAM_TARGET_CHARS,
          ...options,
        });
        acquired = true;
        for (const chunk of pending) {
          stream.append(chunk);
        }
        pending.length = 0;
      });
    })
    .catch(err => {
      disposePolicy();
      console.warn(`[${engine.id}] streaming acquire failed:`, err);
      throw err;
    });

  // A model load can fail before finalize() is reached; keep that failure
  // observable to finalize without creating an unhandled promise rejection.
  ready.catch(() => undefined);

  return {
    appendText(chunk: string) {
      if (dead) {
        return;
      }
      if (engine.id === 'system' && !isContentNetworkAllowed()) {
        dead = true;
        pending.length = 0;
        disposePolicy();
        if (stream) {
          void stream.cancel().catch(() => undefined);
        }
        return;
      }
      if (acquired && stream) {
        stream.append(chunk);
      } else {
        pending.push(chunk);
      }
    },
    async finalize() {
      if (dead) {
        return;
      }
      try {
        await ready;
        await stream?.finalize();
      } finally {
        disposePolicy();
      }
    },
    async cancel() {
      if (dead) {
        return;
      }
      dead = true;
      disposePolicy();
      pending.length = 0;
      if (stream) {
        await stream.cancel();
      }
    },
  };
}
