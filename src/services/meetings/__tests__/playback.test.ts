import {MeetingPlayback} from '../playback';
function fixture() {
  const player = {
    startPlayer: jest.fn(async () => ''),
    stopPlayer: jest.fn(async () => ''),
    seekToPlayer: jest.fn(async () => ''),
    addPlayBackListener: jest.fn(),
    removePlayBackListener: jest.fn(),
    addPlaybackEndListener: jest.fn(),
    removePlaybackEndListener: jest.fn(),
  };
  return {player, playback: new MeetingPlayback(() => player)};
}
it('maps absolute timestamps to the correct retained chunk and local seek', async () => {
  const f = fixture();
  await f.playback.play(['/one.wav', '/two.wav'], 300000, 181500);
  expect(f.player.startPlayer).toHaveBeenCalledWith('file:///two.wav');
  expect(f.player.seekToPlayer).toHaveBeenCalledWith(1500);
  f.player.addPlayBackListener.mock.calls[0][0]({currentPosition: 2000});
  expect(f.playback.positionMs).toBe(182000);
});
it('a stop during native startup prevents late playback activation', async () => {
  const f = fixture();
  let finish!: (v: string) => void;
  f.player.startPlayer.mockImplementation(
    () =>
      new Promise(r => {
        finish = r;
      }),
  );
  const playing = f.playback.play(['/one.wav'], 10000, 0);
  while (!finish) {
    await Promise.resolve();
  }
  const stopping = f.playback.stop();
  finish('');
  await Promise.all([playing, stopping]);
  expect(f.playback.playing).toBe(false);
  expect(f.player.seekToPlayer).not.toHaveBeenCalled();
});

it('does not start audio when dictation takes ownership during a pending native stop', async () => {
  const {microphoneOwnership} =
    require('../microphoneOwnership') as typeof import('../microphoneOwnership');
  const f = fixture();
  let stopped!: (value: string) => void;
  f.player.stopPlayer.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        stopped = resolve;
      }),
  );
  const playing = f.playback.play(['/one.wav'], 10000, 0);
  while (!stopped) {
    await Promise.resolve();
  }
  const release = microphoneOwnership.acquire('dictation');
  try {
    stopped('');
    await playing;
    expect(f.player.startPlayer).not.toHaveBeenCalled();
  } finally {
    release();
    await f.playback.stop();
  }
});

it('waits for pending native playback to settle before microphone preparation completes', async () => {
  const {stopMeetingPlayback} =
    require('../playback') as typeof import('../playback');
  const f = fixture();
  let started!: (value: string) => void;
  f.player.startPlayer.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        started = resolve;
      }),
  );
  const playing = f.playback.play(['/one.wav'], 10000, 0);
  while (!started) {
    await Promise.resolve();
  }
  let settled = false;
  const stopping = stopMeetingPlayback().then(() => {
    settled = true;
  });
  await Promise.resolve();
  expect(settled).toBe(false);
  started('');
  await Promise.all([playing, stopping]);
  expect(f.playback.playing).toBe(false);
  expect(f.player.seekToPlayer).not.toHaveBeenCalled();
});
