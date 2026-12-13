import * as fs from '@dr.pogodin/react-native-fs';
import {
  checkMemoryPack,
  setMemoryPackInstalled,
  semanticMemoryScores,
  semanticScores,
} from '../semanticPack';
import {tokenize, embedBatch, similarity} from '../miniLM';
import type {MemoryRecord} from '../types';

jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/private',
  mkdir: jest.fn(),
  exists: jest.fn(),
  unlink: jest.fn(async () => {}),
  downloadFile: jest.fn(),
  stat: jest.fn(),
  hash: jest.fn(),
  moveFile: jest.fn(),
}));
beforeEach(() => jest.clearAllMocks());
it('never downloads on ordinary retrieval', async () => {
  (fs.exists as jest.Mock).mockResolvedValue(false);
  expect(
    await semanticMemoryScores('housing', [{id: 'a'} as MemoryRecord]),
  ).toBeUndefined();
  expect(fs.downloadFile).not.toHaveBeenCalled();
});
it('discards corrupted downloads before the pack becomes available', async () => {
  (fs.exists as jest.Mock).mockResolvedValue(false);
  (fs.downloadFile as jest.Mock).mockReturnValue({
    promise: Promise.resolve({statusCode: 200}),
  });
  (fs.stat as jest.Mock).mockResolvedValue({size: 231508});
  (fs.hash as jest.Mock).mockResolvedValue('a'.repeat(64));
  await expect(setMemoryPackInstalled(true)).rejects.toThrow(/verification/);
  expect(fs.moveFile).not.toHaveBeenCalled();
  expect(fs.unlink).toHaveBeenCalledWith('/private/memory-minilm-v1');
});
it('detects a truncated installed pack and offers a repair', async () => {
  (fs.exists as jest.Mock).mockResolvedValue(true);
  (fs.stat as jest.Mock).mockResolvedValue({size: 20});
  expect(await checkMemoryPack()).toBe('damaged');
  expect(fs.downloadFile).not.toHaveBeenCalled();
});
it('uses bounded uncased WordPiece with unknown fallback', () => {
  const vocab = new Map([
    ['cafe', 10],
    ['##s', 11],
    ['!', 12],
  ]);
  expect(tokenize('Cafés! ???', vocab)).toEqual([
    101, 10, 11, 12, 100, 100, 100, 102,
  ]);
  expect(tokenize('cafe '.repeat(500), vocab)).toHaveLength(96);
});
it('ignores padded tokens when pooling and normalizes vectors', async () => {
  const hidden = new Float32Array(2 * 4 * 384);
  hidden[0] = 3;
  hidden[1] = 4;
  hidden[3 * 384 + 1] = 100;
  hidden[4 * 384] = 10;
  const session = {
    run: jest.fn(async () => ({last_hidden_state: {data: hidden}})),
  };
  const [a, b] = await embedBatch(session as any, jest.fn() as any, new Map(), [
    'abc',
    'abc xyz',
  ]);
  expect(similarity(a, a)).toBeCloseTo(1);
  expect(similarity(a, b)).toBeCloseTo(0.6);
});
it('does not install files during a notebook lookup or run a cancelled lookup', async () => {
  const candidate = {id: 'Note:1', owner: {}, text: 'Travel by rail'};
  expect(
    await semanticScores('train', [candidate], () => false),
  ).toBeUndefined();
  expect(fs.exists).not.toHaveBeenCalled();
  jest.mocked(fs.exists).mockResolvedValue(false);
  expect(await semanticScores('train', [candidate])).toBeUndefined();
  expect(fs.exists).toHaveBeenCalled();
  expect(fs.downloadFile).not.toHaveBeenCalled();
});
