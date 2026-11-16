import {makeAutoObservable, runInAction} from 'mobx';
import {microphoneOwnership} from './microphoneOwnership';
export interface MeetingPlayer {
  startPlayer(path: string): Promise<string>;
  stopPlayer(): Promise<string>;
  seekToPlayer(ms: number): Promise<string>;
  addPlayBackListener(
    callback: (event: {currentPosition: number}) => void,
  ): void;
  removePlayBackListener(): void;
  addPlaybackEndListener(callback: () => void): void;
  removePlaybackEndListener(): void;
}
const activePlayers = new Set<MeetingPlayback>();
export async function stopMeetingPlayback(): Promise<void> {
  await Promise.all([...activePlayers].map(player => player.stop(true)));
}

/** Owns a separate native player and serializes native starts, seeks and stops. */
export class MeetingPlayback {
  positionMs = 0;
  playing = false;
  error: string | null = null;
  private player: MeetingPlayer | undefined;
  private generation = 0;
  private queue: Promise<unknown> = Promise.resolve();
  constructor(
    private createPlayer: () => MeetingPlayer = () =>
      require('react-native-nitro-sound').createSound(),
  ) {
    makeAutoObservable(
      this,
      {
        player: false,
        generation: false,
        queue: false,
        createPlayer: false,
      } as Parameters<typeof makeAutoObservable>[1],
      {autoBind: true},
    );
  }
  play(
    paths: string[],
    durationMs: number,
    positionMs = this.positionMs,
  ): Promise<void> {
    activePlayers.add(this);
    const generation = ++this.generation;
    const target = Math.max(0, Math.min(durationMs - 1, positionMs));
    const index = Math.floor(target / 180000);
    const task = this.queue
      .then(async () => {
        if (generation !== this.generation) {
          return;
        }
        if (!paths[index] || durationMs <= 0) {
          throw new Error('Prepare this capture’s audio before playback.');
        }
        if (microphoneOwnership.currentOwner) {
          throw new Error('Finish recording before playing audio.');
        }
        const player = this.player ?? (this.player = this.createPlayer());
        player.removePlayBackListener();
        player.removePlaybackEndListener();
        await player.stopPlayer();
        if (generation !== this.generation) {
          return;
        }
        if (microphoneOwnership.currentOwner) {
          throw new Error('Finish recording before playing audio.');
        }
        player.addPlayBackListener(event => {
          if (generation === this.generation) {
            runInAction(() => {
              this.positionMs = Math.min(
                durationMs,
                index * 180000 + event.currentPosition,
              );
            });
          }
        });
        player.addPlaybackEndListener(() => {
          if (generation !== this.generation) {
            return;
          }
          if (index + 1 < paths.length) {
            void this.play(paths, durationMs, (index + 1) * 180000);
          } else {
            runInAction(() => {
              this.playing = false;
              this.positionMs = durationMs;
            });
          }
        });
        await player.startPlayer(`file://${paths[index]}`);
        if (
          generation !== this.generation ||
          microphoneOwnership.currentOwner
        ) {
          await player.stopPlayer();
          return;
        }
        await player.seekToPlayer(target - index * 180000);
        if (generation === this.generation) {
          runInAction(() => {
            this.playing = true;
            this.positionMs = target;
            this.error = null;
          });
        }
      })
      .catch(error => {
        if (generation === this.generation) {
          runInAction(() => {
            this.playing = false;
            this.error = error instanceof Error ? error.message : String(error);
          });
        }
      });
    this.queue = task;
    return task;
  }
  stop(strict = false): Promise<void> {
    const generation = ++this.generation;
    this.playing = false;
    const task = this.queue
      .then(async () => {
        this.player?.removePlayBackListener();
        this.player?.removePlaybackEndListener();
        await this.player?.stopPlayer();
        if (generation === this.generation) {
          activePlayers.delete(this);
        }
      })
      .catch(error => {
        runInAction(() => {
          this.error = String(error);
        });
        if (strict) {
          throw error;
        }
      });
    this.queue = task.catch(() => {});
    return task;
  }
}
