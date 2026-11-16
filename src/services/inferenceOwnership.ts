/** A reservation covers async preparation as well as the completion itself. */
export type InferenceOwner =
  'chat' | 'pattern' | 'meeting-summary' | 'vision' | 'voice' | 'workspace';

export const MODEL_TASK_BUSY_MESSAGE =
  'A model task is already running. Finish it before starting another.';

export interface InferenceLease {
  /** Only the current owner may clear shared generation flags. */
  release(cleanup?: () => void): void;
}

export class InferenceOwnership {
  private lease: {owner: InferenceOwner} | null = null;

  get currentOwner(): InferenceOwner | null {
    return this.lease?.owner ?? null;
  }

  acquire(owner: InferenceOwner, isBusy: () => boolean): InferenceLease {
    if (this.lease || isBusy()) {
      throw new Error(MODEL_TASK_BUSY_MESSAGE);
    }
    const lease = {owner};
    this.lease = lease;
    return {
      release: cleanup => {
        if (this.lease !== lease) {
          return;
        }
        try {
          cleanup?.();
        } finally {
          this.lease = null;
        }
      },
    };
  }
}

export const inferenceOwnership = new InferenceOwnership();
