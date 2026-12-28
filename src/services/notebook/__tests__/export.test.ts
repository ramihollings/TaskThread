import {saveDocuments} from '@react-native-documents/picker';
import * as fs from '@dr.pogodin/react-native-fs';
import {exportNotebook} from '../export';

jest.mock('@react-native-documents/picker', () => ({saveDocuments: jest.fn()}));
jest.mock('@dr.pogodin/react-native-fs', () => ({
  CachesDirectoryPath: '/private cache',
  writeFile: jest.fn(),
  unlink: jest.fn(async () => {}),
}));

const data = {
  notes: [{id: 'hidden-id', updated: 6, text: 'Kitchen lease'}],
  saved: [
    {
      title: 'News',
      source: {name: 'Local', url: 'https://secret.test/feed'},
      summary: 'Public excerpt',
      url: 'https://public.test/story',
      date: 5,
      image: 'https://secret.test/photo',
    },
  ],
  stories: [{title: 'unread'}],
  sources: [{name: 'private feed'}],
};
beforeEach(() => jest.clearAllMocks());
it('exports only readable notebook content using a temporary file', async () => {
  jest
    .mocked(saveDocuments)
    .mockResolvedValueOnce([
      {name: 'Notes', uri: 'content://export', error: null},
    ]);
  expect(await exportNotebook(data)).toBe(true);
  const [path, content] = jest.mocked(fs.writeFile).mock.calls[0];
  expect(content).toContain('Kitchen lease');
  expect(content).toContain('https://public.test/story');
  expect(content).not.toMatch(/secret|hidden-id|unread|private feed/);
  expect(saveDocuments).toHaveBeenCalledWith(
    expect.objectContaining({
      sourceUris: [encodeURI('file://' + path)],
      mimeType: 'text/plain',
    }),
  );
  expect(fs.unlink).toHaveBeenCalledWith(path);
});
it('cleans up when the picker is cancelled or fails', async () => {
  jest
    .mocked(saveDocuments)
    .mockRejectedValueOnce({code: 'OPERATION_CANCELED'})
    .mockResolvedValueOnce([{uri: '', error: 'denied', name: null}]);
  expect(await exportNotebook(data)).toBe(false);
  await expect(exportNotebook(data)).rejects.toThrow();
  expect(fs.unlink).toHaveBeenCalledTimes(2);
});

it('writes only approved excerpts and visible attribution into an agent file', async () => {
  const {exportForAgent} = require('../export') as typeof import('../export');
  const {entry} = require('../recall') as typeof import('../recall');
  const item = entry(
    'Document',
    'hidden-id',
    {data: 'secret'},
    'private filename',
    0,
    'full unselected page',
  );
  const excerpt = 'The train arrives at 6 pm.';
  jest
    .mocked(saveDocuments)
    .mockResolvedValueOnce([
      {name: 'export', uri: 'content://selection', error: null},
    ]);
  expect(
    await exportForAgent([
      {item, excerpt, page: 2, needsReview: true, reason: 'hidden reason'},
    ]),
  ).toBe(true);
  expect(JSON.parse(jest.mocked(fs.writeFile).mock.calls[0][1])).toEqual({
    format: 'task-thread.knowledge.v1',
    entries: [{kind: 'Document', page: 2, needsReview: true, excerpt}],
  });
  expect(saveDocuments).toHaveBeenCalledWith(
    expect.objectContaining({mimeType: 'application/json'}),
  );
  expect(fs.unlink).toHaveBeenCalled();
  expect(() => exportForAgent([])).toThrow();
  expect(() =>
    exportForAgent([{item: {...item, kind: 'Memory'}, excerpt, reason: ''}]),
  ).toThrow();
});

it('exports a Markdown brief with numbered evidence and inert embedded markup', async () => {
  const {exportForAgent} = require('../export') as typeof import('../export');
  const {entry} = require('../recall') as typeof import('../recall');
  const item = entry(
    'Document',
    'hidden-id',
    {key: 'secret'},
    'private filename',
    0,
    'full unselected page',
  );
  const excerpt =
    'Passage\n\r![remote](https://image.example)\n<script>hidden</script>';
  jest
    .mocked(saveDocuments)
    .mockResolvedValueOnce([
      {name: 'brief.md', uri: 'content://file', error: null},
    ]);
  expect(
    await exportForAgent(
      [
        {
          item,
          excerpt,
          page: 2,
          chunkId: 'p2-c1',
          needsReview: true,
          reason: 'hidden reason',
        },
      ],
      'markdown',
    ),
  ).toBe(true);
  const [path, content] = jest.mocked(fs.writeFile).mock.calls[0];
  expect(content).toContain('## 1. Document · Page 2 · Needs verification');
  expect(content).toContain('\n    ![remote]');
  expect(content).toContain('\n    <script>');
  expect(content).not.toMatch(
    /hidden-id|private filename|full unselected|secret|hidden reason|p2-c1/,
  );
  expect(saveDocuments).toHaveBeenCalledWith(
    expect.objectContaining({
      fileName: 'Task-Thread-Knowledge.md',
      mimeType: 'text/markdown',
    }),
  );
  expect(path).toMatch(/\.md$/);
  expect(fs.unlink).toHaveBeenCalledWith(path);
});
