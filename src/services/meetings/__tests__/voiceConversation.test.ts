import {VoiceConversation, type VoiceRuntime} from '../voiceConversation';
function fixture() {
  const engine = {
    completion: jest.fn(async () => ({text: 'Hello', content: 'Hello'})),
    stopCompletion: jest.fn(async () => {}),
  };
  const release = jest.fn();
  const runtime: VoiceRuntime = {
    resolve: jest.fn(() => ({
      engine,
      key: 'one',
      local: true,
      inputBytes: 1000,
    })),
    acquire: jest.fn(() => release),
    stopSpeaking: jest.fn(async () => {}),
    speak: jest.fn(async () => {}),
  };
  return {
    engine,
    runtime,
    release,
    conversation: new VoiceConversation(runtime),
  };
}
it('refuses cloud engines before any inference or speech request', async () => {
  const f = fixture();
  (f.runtime.resolve as jest.Mock).mockReturnValue({
    engine: f.engine,
    key: 'remote',
    local: false,
    inputBytes: 1000,
  });
  await f.conversation.reply('Private thought');
  expect(f.engine.completion).not.toHaveBeenCalled();
  expect(f.conversation.error).toContain('on-device');
});
it('bounds history, includes completed turns and releases native ownership', async () => {
  const f = fixture();
  await f.conversation.reply('First');
  await f.conversation.reply('Second');
  expect(f.engine.completion).toHaveBeenLastCalledWith(
    expect.objectContaining({
      messages: expect.arrayContaining([
        {role: 'assistant', content: 'Hello'},
        {role: 'user', content: 'Second'},
      ]),
    }),
  );
  expect(f.release).toHaveBeenCalledTimes(2);
  expect(f.runtime.speak).toHaveBeenCalledTimes(2);
  for (let n = 0; n < 5; n++) {
    await f.conversation.reply('Another');
  }
  expect(f.engine.completion).toHaveBeenCalledTimes(6);
  expect(f.conversation.error).toContain('six');
});
it('cancellation during native work waits for settlement and ignores late output', async () => {
  const f = fixture();
  let complete!: (v: any) => void;
  f.engine.completion.mockImplementation(
    () =>
      new Promise(resolve => {
        complete = resolve;
      }),
  );
  const task = f.conversation.reply('Private thought');
  while (!complete) {
    await Promise.resolve();
  }
  const stopping = f.conversation.stop();
  expect(f.engine.stopCompletion).toHaveBeenCalledTimes(1);
  expect(f.release).not.toHaveBeenCalled();
  complete({text: 'late', content: 'late'});
  await Promise.all([task, stopping]);
  expect(f.conversation.turns).toEqual([]);
  expect(f.runtime.speak).not.toHaveBeenCalled();
  expect(f.release).toHaveBeenCalledTimes(1);
});
it('does not start inference if cancelled while speech is stopping', async () => {
  const f = fixture();
  let resume!: () => void;
  (f.runtime.stopSpeaking as jest.Mock).mockImplementationOnce(
    () =>
      new Promise<void>(r => {
        resume = r;
      }),
  );
  const task = f.conversation.reply('hi');
  const stopping = f.conversation.stop();
  resume();
  await Promise.all([task, stopping]);
  expect(f.engine.completion).not.toHaveBeenCalled();
});
it('checks native model identity after asynchronous preparation', async () => {
  const f = fixture();
  (f.runtime.resolve as jest.Mock)
    .mockReturnValueOnce({
      engine: f.engine,
      key: 'one',
      local: true,
      inputBytes: 1000,
    })
    .mockReturnValueOnce({
      engine: f.engine,
      key: 'two',
      local: true,
      inputBytes: 1000,
    });
  await f.conversation.reply('Hi');
  expect(f.engine.completion).not.toHaveBeenCalled();
  expect(f.conversation.error).toContain('changed');
});
