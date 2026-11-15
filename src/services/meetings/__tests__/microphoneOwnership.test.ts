import {MicrophoneOwnership} from '../microphoneOwnership';

describe('microphone ownership', () => {
  it('rejects another capture until the current owner releases', () => {
    const ownership = new MicrophoneOwnership();
    const releaseDictation = ownership.acquire('dictation');
    expect(() => ownership.acquire('meeting')).toThrow(/microphone/i);
    releaseDictation();
    const releaseMeeting = ownership.acquire('meeting');
    expect(ownership.currentOwner).toBe('meeting');
    releaseDictation();
    expect(ownership.currentOwner).toBe('meeting');
    releaseMeeting();
    expect(ownership.currentOwner).toBeNull();
  });
});
