import {chatDataset} from '../firebase/chatSync';
jest.mock('../../database', () => ({
  isDatabaseDegraded: () => false,
  database: {
    read: (run: () => unknown) => run(),
    collections: {
      get: (name: string) => ({
        query: () => ({
          fetch: async () =>
            name === 'chat_sessions'
              ? [
                  {
                    id: 'chat',
                    title: 'Test',
                    date: '2026-12-10',
                    providerKey: 'private',
                  },
                ]
              : [
                  {
                    id: 'file',
                    type: 'file',
                    sessionId: 'chat',
                    uri: 'file:///private',
                  },
                  {
                    id: 'reply',
                    type: 'assistant_turn',
                    sessionId: 'chat',
                    author: 'assistant',
                    position: 1,
                    createdAt: 1,
                    metadata: JSON.stringify({
                      steps: [
                        {
                          content: 'Visible',
                          reasoningContent: 'private',
                          toolCalls: ['private'],
                          toolOutcomes: ['private'],
                        },
                      ],
                    }),
                  },
                ],
        }),
      }),
    },
  },
}));
const store = {
  activeSessionId: null,
  isGenerating: false,
  isPreparing: false,
  loadSessionList: async () => {},
};
it('exports visible answers without file, tool, reasoning or provider data', async () => {
  const channel = chatDataset(store);
  const raw = JSON.stringify(await channel.read());
  expect(raw).not.toContain('private');
  const chats = channel.parse(raw);
  expect(chats[0].messages.map(m => m.text)).toEqual(['Visible']);
  expect(() => channel.parse(JSON.stringify([...chats, ...chats]))).toThrow(
    'Invalid chat',
  );
});
it('waits for generation to finish before taking a snapshot', async () => {
  await expect(
    chatDataset({...store, isGenerating: true}).read(),
  ).rejects.toThrow('Chat busy');
});
