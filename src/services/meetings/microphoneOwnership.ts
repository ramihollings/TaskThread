/** The native PCM source is global: two listeners cannot capture independently. */
export type MicrophoneOwner = 'dictation' | 'meeting';

export class MicrophoneOwnership {
  private lease: {owner: MicrophoneOwner} | null = null;

  get currentOwner(): MicrophoneOwner | null {
    return this.lease?.owner ?? null;
  }

  acquire(owner: MicrophoneOwner): () => void {
    if (this.lease) {
      throw new Error(
        `The microphone is already being used for ${this.lease.owner}. Stop that capture first.`,
      );
    }
    const lease = {owner};
    this.lease = lease;
    return () => {
      if (this.lease === lease) {
        this.lease = null;
      }
    };
  }
}

export const microphoneOwnership = new MicrophoneOwnership();
