/* eslint-disable no-void */
import {makeAutoObservable, runInAction} from 'mobx';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {AppState} from 'react-native';

import {
  meetingRepository,
  type MeetingRecord,
  type MeetingRepository,
} from '../services/meetings/meetingFiles';
import {
  meetingPcmRecorder,
  MeetingRecordingError,
  type MeetingRecording,
  type MeetingRecordingStopReason,
} from '../services/meetings/pcmRecorder';
import {
  normalizeAudio,
  cancelAudioNormalization,
} from '../services/meetings/audioNormalizer';
import {
  summarizeMeeting,
  type MeetingSummaryRuntime,
} from '../services/meetings/summary';
import {
  requestMicPermission,
  whisperEngine,
  type MicPermissionRationale,
  type MicPermissionResult,
} from '../services/stt';
import type {MemoryInput} from '../services/memory/types';
import {ModelOrigin} from '../utils/types';
import {inferenceOwnership} from '../services/inferenceOwnership';
import {
  microphoneOwnership,
  type MicrophoneOwnership,
} from '../services/meetings/microphoneOwnership';

export type MeetingState =
  | 'idle'
  | 'requesting-permission'
  | 'recording'
  | 'importing'
  | 'downloading-model'
  | 'transcribing'
  | 'summarizing'
  | 'cancelling'
  | 'error';
export interface ImportedMeetingAudio {
  uri: string;
  name?: string | null;
  size?: number | null;
}
export const MAX_IMPORTED_AUDIO_BYTES = 256 * 1024 * 1024;

export interface MeetingStoreDeps {
  isForeground?: () => boolean;
  microphone?: MicrophoneOwnership;
  repository: MeetingRepository;
  recorder: {
    start(
      directory: string,
      onStopRequired?: (reason: MeetingRecordingStopReason) => void,
    ): Promise<void>;
    stop(): Promise<MeetingRecording>;
    cancel(): Promise<void>;
  };
  engine: {
    isModelInstalled(): Promise<boolean>;
    downloadModel(onProgress?: (progress: number) => void): Promise<void>;
    cancelModelDownload(): void;
    transcribeFile(
      path: string,
      options: {signal?: AbortSignal; onProgress?: (progress: number) => void},
    ): Promise<string>;
  };
  requestPermission(
    rationale: MicPermissionRationale,
  ): Promise<MicPermissionResult>;
  copyImport(
    file: ImportedMeetingAudio,
    capture: MeetingRecord,
  ): Promise<string>;
  normalize: typeof normalizeAudio;
  cancelNormalize: typeof cancelAudioNormalization;
  summaryRuntime: MeetingSummaryRuntime;
  stopSpeaking(): Promise<void>;
  addMemory(input: MemoryInput): Promise<unknown>;
  openChat(title: string, text: string): Promise<void>;
}

function runtimeStores(): typeof import('./index') {
  // Runtime access avoids loading native model/account stores at module evaluation.
  return require('./index');
}

function runtimeMemory(): (typeof import('./MemoryStore'))['memoryStore'] {
  return require('./MemoryStore').memoryStore;
}

const summaryRuntime: MeetingSummaryRuntime = {
  isCurrent(target) {
    const current = summaryRuntime.resolve();
    return current?.key === target.key && current.engine === target.engine;
  },
  resolve() {
    const {modelStore, serverStore} = runtimeStores();
    const model = modelStore.activeModel;
    const engine = modelStore.engine;
    if (!model || !engine) {
      return undefined;
    }
    const isRemote = model.origin === ModelOrigin.REMOTE;
    const server = model.serverId
      ? serverStore.servers.find(item => item.id === model.serverId)
      : undefined;
    return {
      engine,
      key: `${model.id}|${modelStore.contextId}|${server?.url ?? ''}`,
      label: `${model.name}${isRemote ? ` · ${model.serverName ?? 'connected provider'}${server?.url ? ` (${server.url})` : ''}` : ' · on device'}`,
      isRemote,
      inputBytes: Math.max(
        256,
        Math.min(6000, (modelStore.contextInitParams?.n_ctx ?? 4096) - 1024),
      ),
    };
  },
  acquire() {
    const {modelStore, chatSessionStore} = runtimeStores();
    const lease = inferenceOwnership.acquire(
      'meeting-summary',
      () =>
        modelStore.inferencing ||
        chatSessionStore.isGenerating ||
        runtimeMemory().isConsolidating,
    );
    try {
      modelStore.setInferencing(true);
    } catch (error) {
      lease.release();
      throw error;
    }
    return () => lease.release(() => modelStore.setInferencing(false));
  },
};

export function createMeetingRuntimeDeps(): MeetingStoreDeps {
  return {
    repository: meetingRepository,
    isForeground: () => AppState.currentState === 'active',
    microphone: microphoneOwnership,
    recorder: meetingPcmRecorder,
    engine: whisperEngine,
    requestPermission: requestMicPermission,
    normalize: normalizeAudio,
    cancelNormalize: cancelAudioNormalization,
    summaryRuntime,
    async copyImport(file, capture) {
      if (file.size && file.size > MAX_IMPORTED_AUDIO_BYTES) {
        throw new Error('Audio import is limited to 256 MiB and 60 minutes.');
      }
      const source = await RNFS.stat(file.uri);
      if (source.size <= 0 || source.size > MAX_IMPORTED_AUDIO_BYTES) {
        throw new Error('Choose a nonempty audio file no larger than 256 MiB.');
      }
      const extension = file.name?.match(/\.([a-z0-9]{1,8})$/i)?.[1] ?? 'audio';
      const path = `${capture.directory}/original.${extension.toLowerCase()}`;
      await RNFS.copyFile(file.uri, path);
      return path;
    },
    async stopSpeaking() {
      await runtimeStores().ttsStore.stop();
    },
    async addMemory(input) {
      return runtimeMemory().addMemory(input);
    },
    async openChat(title, text) {
      const {chatSessionStore, modelStore} = runtimeStores();
      const lease = inferenceOwnership.acquire(
        'chat',
        () => chatSessionStore.isGenerating || modelStore.inferencing,
      );
      try {
        const {user} = require('../utils/chat');
        const previous = chatSessionStore.activeSessionId;
        await chatSessionStore.createNewSession(title, [
          {
            id: `meeting-${Date.now()}-${Math.random().toString(36).slice(2)}`,
            type: 'text',
            text,
            author: user,
            createdAt: Date.now(),
          },
        ]);
        if (
          !chatSessionStore.activeSessionId ||
          chatSessionStore.activeSessionId === previous
        ) {
          throw new Error(
            'The chat could not be created. Your capture is unchanged.',
          );
        }
      } finally {
        lease.release();
      }
    },
  };
}

function checkCancelled(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new Error('Capture operation cancelled.');
  }
}

/** Local audio pipeline. Text leaves the device only through an explicit action. */
export class MeetingStore {
  meetings: MeetingRecord[] = [];
  selectedId: string | null = null;
  state: MeetingState = 'idle';
  progress = 0;
  error: string | null = null;
  notice: string | null = null;
  transcriptDraft = '';
  summaryDraft = '';
  dirty = false;
  loaded = false;
  recordingStartedAt: number | null = null;
  private readonly deps: MeetingStoreDeps;
  private activeTask: Promise<void> | null = null;
  private controller: AbortController | null = null;
  private operationId = '';
  private sequence = 0;
  private selectionGeneration = 0;
  private recordingCaptureId: string | null = null;

  constructor(deps: MeetingStoreDeps = createMeetingRuntimeDeps()) {
    this.deps = deps;
    makeAutoObservable(
      this,
      {
        deps: false,
        activeTask: false,
        controller: false,
        operationId: false,
        sequence: false,
        selectionGeneration: false,
        recordingCaptureId: false,
      } as Parameters<typeof makeAutoObservable>[1],
      {autoBind: true},
    );
  }

  get selected(): MeetingRecord | undefined {
    return this.meetings.find(item => item.id === this.selectedId);
  }

  get isBusy(): boolean {
    return this.state !== 'idle' && this.state !== 'error';
  }

  get summaryTarget(): ReturnType<MeetingSummaryRuntime['resolve']> {
    return this.deps.summaryRuntime.resolve();
  }

  private fail(error: unknown): void {
    this.error = error instanceof Error ? error.message : String(error);
    this.state = 'error';
  }

  async load(): Promise<void> {
    await this.run('importing', async signal => {
      const recovered = await this.deps.repository.recoverRecordings();
      checkCancelled(signal);
      await this.refresh();
      if (recovered) {
        runInAction(() => {
          this.notice =
            'Recovered completed audio pieces from an interrupted recording. Select that capture to transcribe them.';
        });
      }
    });
  }

  private async refresh(): Promise<void> {
    const items = await this.deps.repository.list();
    runInAction(() => {
      this.meetings = items;
      this.loaded = true;
    });
  }

  async select(id: string): Promise<void> {
    if (this.isBusy) {
      return;
    }
    const generation = ++this.selectionGeneration;
    this.selectedId = id;
    this.error = null;
    this.notice = null;
    this.state = 'importing';
    this.transcriptDraft = '';
    this.summaryDraft = '';
    this.dirty = false;
    try {
      const [text, summary] = await Promise.all([
        this.deps.repository.readTranscript(id),
        this.deps.repository.readSummary(id),
      ]);
      if (generation !== this.selectionGeneration) {
        return;
      }
      runInAction(() => {
        this.transcriptDraft = text;
        this.summaryDraft = summary;
        this.dirty = false;
      });
    } catch (error) {
      if (generation === this.selectionGeneration) {
        runInAction(() => {
          this.transcriptDraft = '';
          this.summaryDraft = '';
          this.fail(
            new Error(
              `Saved text could not be opened. Audio is retained for retry. ${error instanceof Error ? error.message : String(error)}`,
            ),
          );
        });
      }
    } finally {
      if (
        generation === this.selectionGeneration &&
        this.state === 'importing'
      ) {
        runInAction(() => {
          this.state = 'idle';
        });
      }
    }
  }

  updateTranscript(text: string): void {
    if (text !== this.transcriptDraft && this.summaryDraft) {
      this.summaryDraft = '';
      this.notice =
        'Transcript changed. Generate a new summary to reflect your edits.';
    }
    this.transcriptDraft = text;
    this.dirty = true;
  }

  updateSummary(text: string): void {
    this.summaryDraft = text;
    this.dirty = true;
  }

  private run(
    state: MeetingState,
    work: (signal: AbortSignal, operationId: string) => Promise<void>,
    fromRecording = false,
  ): Promise<void> {
    if (this.isBusy && !(fromRecording && this.state === 'recording')) {
      return Promise.resolve();
    }
    const controller = new AbortController();
    const operationId = `capture-${Date.now()}-${++this.sequence}`;
    this.controller = controller;
    this.operationId = operationId;
    this.state = state;
    this.error = null;
    this.notice = null;
    this.progress = 0;
    ++this.selectionGeneration;
    const task = (async () => {
      try {
        await work(controller.signal, operationId);
      } catch (error) {
        runInAction(() => {
          if (controller.signal.aborted) {
            this.notice =
              'Cancelled. Retained audio can be transcribed again from capture history.';
          } else {
            this.fail(error);
          }
        });
      } finally {
        runInAction(() => {
          if (this.controller !== controller) {
            return;
          }
          if (
            this.state !== 'error' &&
            this.state !== 'recording' &&
            this.state !== 'cancelling'
          ) {
            this.state = 'idle';
          }
          this.controller = null;
          this.activeTask = null;
        });
      }
    })();
    this.activeTask = task;
    return task;
  }

  startRecording(
    rationale: MicPermissionRationale = {
      title: 'Record a meeting',
      message: 'Use your microphone for a local meeting recording.',
      buttonPositive: 'Continue',
      buttonNegative: 'Cancel',
    },
  ): Promise<void> {
    if (!this.isBusy) {
      this.recordingCaptureId = null;
    }
    return this.run('requesting-permission', async signal => {
      const checkForeground = () => {
        checkCancelled(signal);
        if (this.deps.isForeground && !this.deps.isForeground()) {
          throw new Error(
            'Keep Task Thread in the foreground to start recording.',
          );
        }
      };
      checkForeground();
      const permission = await this.deps.requestPermission(rationale);
      checkForeground();
      if (permission !== 'granted') {
        throw new Error(
          permission === 'never-ask-again'
            ? 'Microphone permission is blocked. Enable it in system Settings.'
            : 'Microphone permission was denied.',
        );
      }
      await this.deps.stopSpeaking();
      checkForeground();
      if (this.deps.microphone?.currentOwner) {
        throw new Error('Finish dictation before recording a meeting.');
      }
      const capture = await this.deps.repository.create(
        `Meeting · ${new Date().toLocaleDateString()}`,
      );
      this.recordingCaptureId = capture.id;
      await this.refresh();
      runInAction(() => {
        this.selectedId = capture.id;
        this.transcriptDraft = '';
        this.summaryDraft = '';
        this.dirty = false;
      });
      checkForeground();
      await this.deps.recorder.start(capture.directory, reason => {
        void this.stopRecording(
          false,
          reason === 'duration-limit'
            ? 'Recording reached the 60-minute limit. Transcribe the retained audio when ready.'
            : 'Recording stopped to protect captured audio. Transcribe the retained parts when ready.',
        );
      });
      if (
        signal.aborted ||
        (this.deps.isForeground && !this.deps.isForeground())
      ) {
        await this.deps.recorder.cancel();
        checkForeground();
      }
      runInAction(() => {
        this.recordingStartedAt = Date.now();
        this.state = 'recording';
      });
    });
  }

  stopRecording(transcribe = true, notice?: string): Promise<void> {
    if (this.state !== 'recording' || !this.selected) {
      return Promise.resolve();
    }
    const capture = this.selected;
    return this.run(
      'transcribing',
      async signal => {
        let recording: MeetingRecording;
        try {
          recording = await this.deps.recorder.stop();
        } catch (error) {
          if (
            error instanceof MeetingRecordingError &&
            error.recording.segments.length
          ) {
            await this.deps.repository.setAudio(
              capture.id,
              error.recording.segments,
              error.recording.durationMs,
            );
            await this.refresh();
          }
          throw error;
        } finally {
          runInAction(() => {
            this.recordingStartedAt = null;
          });
        }
        await this.deps.repository.setAudio(
          capture.id,
          recording.segments,
          recording.durationMs,
        );
        this.recordingCaptureId = null;
        await this.refresh();
        checkCancelled(signal);
        if (transcribe) {
          await this.transcribe(recording.segments, signal);
        } else {
          runInAction(() => {
            this.notice =
              notice ?? 'Recording retained. Choose Transcribe when ready.';
          });
        }
      },
      true,
    );
  }

  importAudio(file: ImportedMeetingAudio): Promise<void> {
    return this.run('importing', async (signal, operationId) => {
      if (file.size && file.size > MAX_IMPORTED_AUDIO_BYTES) {
        throw new Error('Audio import is limited to 256 MiB and 60 minutes.');
      }
      const capture = await this.deps.repository.create(
        file.name?.replace(/\.[^.]+$/, '') || 'Imported meeting',
      );
      await this.refresh();
      runInAction(() => {
        this.selectedId = capture.id;
        this.transcriptDraft = '';
        this.summaryDraft = '';
        this.dirty = false;
      });
      checkCancelled(signal);
      const originalPath = await this.deps.copyImport(file, capture);
      await this.deps.repository.setAudio(capture.id, [], 0, originalPath);
      await this.refresh();
      checkCancelled(signal);
      const audio = await this.deps.normalize(
        originalPath,
        `${capture.directory}/normalized`,
        operationId,
      );
      await this.deps.repository.setAudio(
        capture.id,
        audio.segments,
        audio.durationMs,
        originalPath,
      );
      this.recordingCaptureId = null;
      await this.refresh();
      checkCancelled(signal);
      await this.transcribe(audio.segments, signal);
    });
  }

  retryTranscription(): Promise<void> {
    const capture = this.selected;
    if (!capture) {
      return Promise.resolve();
    }
    return this.run('transcribing', async (signal, operationId) => {
      let paths = capture.audioPaths;
      if (!paths.length && capture.originalPath) {
        runInAction(() => {
          this.state = 'importing';
        });
        const audio = await this.deps.normalize(
          capture.originalPath,
          `${capture.directory}/normalized`,
          operationId,
        );
        await this.deps.repository.setAudio(
          capture.id,
          audio.segments,
          audio.durationMs,
        );
        await this.refresh();
        checkCancelled(signal);
        paths = audio.segments;
      }
      await this.transcribe(paths, signal);
    });
  }

  private async transcribe(
    paths: string[],
    signal: AbortSignal,
  ): Promise<void> {
    const releaseMicrophone = (
      this.deps.microphone ?? microphoneOwnership
    ).acquire('meeting');
    try {
      await this.transcribeOwned(paths, signal);
    } finally {
      releaseMicrophone();
    }
  }

  private async transcribeOwned(
    paths: string[],
    signal: AbortSignal,
  ): Promise<void> {
    if (!paths.length) {
      throw new Error('No recorded audio is available for this capture.');
    }
    const installed = await this.deps.engine.isModelInstalled();
    checkCancelled(signal);
    if (!installed) {
      runInAction(() => {
        this.state = 'downloading-model';
      });
      await this.deps.engine.downloadModel(progress => {
        if (!signal.aborted) {
          runInAction(() => {
            this.progress = progress;
          });
        }
      });
    }
    checkCancelled(signal);
    runInAction(() => {
      this.state = 'transcribing';
      this.progress = 0;
      this.summaryDraft = '';
    });
    const parts: string[] = [];
    for (let i = 0; i < paths.length; i++) {
      checkCancelled(signal);
      const text = await this.deps.engine.transcribeFile(paths[i], {
        signal,
        onProgress: progress => {
          if (!signal.aborted) {
            runInAction(() => {
              this.progress = (i + progress) / paths.length;
            });
          }
        },
      });
      checkCancelled(signal);
      if (text.trim()) {
        parts.push(text.trim());
      }
      runInAction(() => {
        this.transcriptDraft = parts.join('\n\n');
        this.dirty = true;
      });
    }
    if (!parts.length) {
      throw new Error(
        'Whisper detected no speech. The audio is retained for retry.',
      );
    }
    runInAction(() => {
      this.progress = 1;
      this.notice =
        'Review and edit the transcript, then save it to your workspace.';
    });
  }

  async cancel(): Promise<void> {
    if (!this.isBusy || this.state === 'cancelling') {
      return;
    }
    const previous = this.state;
    ++this.selectionGeneration;
    const recordingCaptureId = this.recordingCaptureId;
    const task = this.activeTask;
    this.state = 'cancelling';
    this.controller?.abort();
    let cleanupError: unknown;
    try {
      if (previous === 'recording') {
        await this.deps.recorder.cancel();
        runInAction(() => {
          this.recordingStartedAt = null;
        });
      }
      if (previous === 'downloading-model') {
        this.deps.engine.cancelModelDownload();
      }
      if (previous === 'importing') {
        await this.deps.cancelNormalize(this.operationId);
      }
    } catch (error) {
      cleanupError = error;
    }
    await task;
    const discardedCaptureId = this.recordingCaptureId ?? recordingCaptureId;
    if (
      !cleanupError &&
      discardedCaptureId &&
      (previous === 'recording' || previous === 'requesting-permission')
    ) {
      try {
        await this.deps.repository.remove(discardedCaptureId);
        await this.refresh();
        runInAction(() => {
          this.recordingCaptureId = null;
          this.selectedId = null;
          this.transcriptDraft = '';
          this.summaryDraft = '';
          this.dirty = false;
        });
      } catch (error) {
        cleanupError = error;
      }
    }
    runInAction(() => {
      if (cleanupError) {
        this.fail(cleanupError);
      } else {
        this.state = 'idle';
        this.notice =
          previous === 'recording'
            ? 'Recording discarded.'
            : 'Cancelled. Retained audio remains available in capture history.';
      }
    });
  }

  saveTranscript(): Promise<void> {
    const capture = this.selected;
    if (!capture) {
      return Promise.resolve();
    }
    return this.run('transcribing', async () => {
      await this.deps.repository.saveTranscript(
        capture.id,
        this.transcriptDraft,
      );
      if (this.summaryDraft.trim()) {
        await this.deps.repository.saveSummary(capture.id, this.summaryDraft);
      }
      await this.refresh();
      runInAction(() => {
        this.dirty = false;
        this.notice =
          this.deps.repository.lastWarning ??
          'Saved to your workspace on this device.';
      });
    });
  }

  generateSummary(options: {cloudConsentKey?: string} = {}): Promise<void> {
    return this.run('summarizing', async signal => {
      const summary = await summarizeMeeting(this.transcriptDraft, {
        runtime: this.deps.summaryRuntime,
        signal,
        cloudConsentKey: options.cloudConsentKey,
        onProgress: progress => {
          runInAction(() => {
            this.progress = progress;
          });
        },
      });
      checkCancelled(signal);
      runInAction(() => {
        this.summaryDraft = summary;
        this.dirty = true;
        this.notice = 'Summary ready. Review it before saving or sharing.';
      });
    });
  }

  saveToMemory(): Promise<void> {
    return this.run('transcribing', async () => {
      const text = this.summaryDraft.trim() || this.transcriptDraft.trim();
      if (!text || !this.selected) {
        throw new Error('Choose a capture with text to save to Memory.');
      }
      await this.deps.addMemory({
        kind: 'page',
        title: this.selected.title,
        content: text,
        pinnedToIndex: false,
      });
      runInAction(() => {
        this.notice =
          'Saved to Memory. Its existing chat and consolidation settings apply.';
      });
    });
  }

  async openInChat(): Promise<boolean> {
    let opened = false;
    await this.run('transcribing', async () => {
      const text = this.summaryDraft.trim() || this.transcriptDraft.trim();
      if (!text || !this.selected) {
        throw new Error('Choose a capture with text to open in chat.');
      }
      if (text.length > 12000) {
        throw new Error(
          'This transcript is too long for a new chat. Generate a summary, or shorten the text to 12,000 characters.',
        );
      }
      await this.deps.openChat(this.selected.title, text);
      opened = true;
    });
    return opened;
  }

  deleteMeeting(id: string): Promise<void> {
    return this.run('transcribing', async () => {
      await this.deps.repository.remove(id);
      await this.refresh();
      if (this.selectedId === id) {
        runInAction(() => {
          this.selectedId = null;
          this.transcriptDraft = '';
          this.summaryDraft = '';
          this.dirty = false;
        });
      }
      runInAction(() => {
        this.notice = 'Capture and its owned audio/text files deleted.';
      });
    });
  }
}

export const meetingStore = new MeetingStore();
