import {makeAutoObservable, runInAction} from 'mobx';
import type {CompletionEngine} from '../../utils/completionTypes';
export const VOICE_TURN_LIMIT = 6;
export interface VoiceTurn {
  id: string;
  prompt: string;
  response: string;
}
export interface VoiceTarget {
  engine: CompletionEngine;
  key: string;
  local: boolean;
  inputBytes: number;
}
export interface VoiceRuntime {
  resolve(): VoiceTarget | undefined;
  acquire(): () => void;
  stopSpeaking(): Promise<void>;
  speak(id: string, text: string): Promise<void>;
}
function byteLength(text: string): number {
  let bytes = 0;
  for (const c of text) {
    const n = c.codePointAt(0)!;
    bytes += n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
  }
  return bytes;
}
/** Small foreground conversation. Never calls tools, a router, or a cloud model. */
export class VoiceConversation {
  turns: VoiceTurn[] = [];
  busy = false;
  error: string | null = null;
  private controller: AbortController | undefined;
  private task: Promise<void> | undefined;
  constructor(private runtime: VoiceRuntime) {
    makeAutoObservable(
      this,
      {runtime: false, controller: false, task: false} as Parameters<
        typeof makeAutoObservable
      >[1],
      {autoBind: true},
    );
  }
  reply(prompt: string): Promise<void> {
    if (this.busy) {
      return this.task ?? Promise.resolve();
    }
    const text = prompt.trim();
    if (!text) {
      return Promise.resolve();
    }
    if (this.turns.length >= VOICE_TURN_LIMIT) {
      this.error =
        'Save or clear these six turns to start a fresh voice conversation.';
      return Promise.resolve();
    }
    this.busy = true;
    this.error = null;
    const controller = new AbortController();
    this.controller = controller;
    const task = this.run(text, controller)
      .catch(error => {
        if (!controller.signal.aborted) {
          runInAction(() => {
            this.error = error instanceof Error ? error.message : String(error);
          });
        }
      })
      .finally(() => {
        runInAction(() => {
          if (this.controller === controller) {
            this.busy = false;
            this.controller = undefined;
            this.task = undefined;
          }
        });
      });
    this.task = task;
    return task;
  }
  private async run(
    prompt: string,
    controller: AbortController,
  ): Promise<void> {
    const target = this.runtime.resolve();
    if (!target?.local) {
      throw new Error(
        'Load an on-device model in Library to talk privately with Thread.',
      );
    }
    const budget = Math.max(256, Math.min(6000, target.inputBytes));
    if (byteLength(prompt) > budget) {
      throw new Error('Shorten this turn to fit your selected model.');
    }
    const release = this.runtime.acquire();
    let stopping: Promise<void> | undefined;
    let completing = false;
    const onAbort = () => {
      if (completing) {
        stopping = target.engine.stopCompletion().catch(() => {});
      }
    };
    controller.signal.addEventListener('abort', onAbort);
    try {
      await this.runtime.stopSpeaking();
      if (controller.signal.aborted) {
        return;
      }
      const current = this.runtime.resolve();
      if (
        current?.key !== target.key ||
        current.engine !== target.engine ||
        !current.local
      ) {
        throw new Error('The loaded model changed. Try this turn again.');
      }
      let remaining = budget - byteLength(prompt);
      const history: VoiceTurn[] = [];
      for (const turn of [...this.turns].reverse()) {
        const size = byteLength(turn.prompt + turn.response);
        if (size > remaining) {
          break;
        }
        remaining -= size;
        history.unshift(turn);
      }
      completing = true;
      const result = await target.engine.completion({
        messages: [
          {
            role: 'system',
            content:
              'You are Thread, a helpful private voice companion. Reply clearly and briefly in the user’s language. Do not claim to execute tasks or access external sources. Ask when information is missing.',
          },
          ...history.flatMap(turn => [
            {role: 'user' as const, content: turn.prompt},
            {role: 'assistant' as const, content: turn.response},
          ]),
          {role: 'user', content: prompt},
        ],
        n_predict: 384,
        temperature: 0.5,
      });
      completing = false;
      if (controller.signal.aborted || result.interrupted) {
        return;
      }
      if (result.context_full || result.truncated) {
        throw new Error(
          'This model ran out of context. Start a fresh voice conversation or load a model with more context.',
        );
      }
      const response = (result.content || result.text).trim();
      if (!response) {
        throw new Error('The model returned no reply. Try again.');
      }
      const turn = {
        id: `voice-${Date.now()}-${this.turns.length}`,
        prompt,
        response,
      };
      runInAction(() => {
        this.turns = [...this.turns, turn];
      });
      if (!controller.signal.aborted) {
        await this.runtime.speak(turn.id, response);
      }
    } finally {
      controller.signal.removeEventListener('abort', onAbort);
      await stopping;
      release();
    }
  }
  async stop(): Promise<void> {
    this.controller?.abort();
    await this.runtime.stopSpeaking();
    await this.task;
  }
  clear(): void {
    if (!this.busy) {
      this.turns = [];
      this.error = null;
    }
  }
  get text(): string {
    return this.turns
      .map(turn => `You: ${turn.prompt}\n\nThread: ${turn.response}`)
      .join('\n\n---\n\n');
  }
}
