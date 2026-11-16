jest.mock('@dr.pogodin/react-native-fs', () => ({
  stat: jest.fn(),
  hash: jest.fn(),
}));
import * as RNFS from '@dr.pogodin/react-native-fs';
import {verifyCatalogDownload} from '../verifyDownload';
import type {Model} from '../../../utils/types';
const sha = 'a'.repeat(64);
const model = {
  size: 123,
  downloadUrl: `https://huggingface.co/a/b/resolve/${'b'.repeat(40)}/x.gguf`,
  catalog: {sha256: sha},
} as Model;
beforeEach(() => {
  jest.clearAllMocks();
});
it('checks exact size and SHA-256 for pinned downloads', async () => {
  (RNFS.stat as jest.Mock).mockResolvedValue({size: 123});
  (RNFS.hash as jest.Mock).mockResolvedValue(sha);
  expect(await verifyCatalogDownload(model, '/app/x')).toBe(sha);
  expect(RNFS.hash).toHaveBeenCalledWith('/app/x', 'sha256');
});
it('rejects same-size corrupted bytes and never trusts a persisted hash', async () => {
  (RNFS.stat as jest.Mock).mockResolvedValue({size: 123});
  (RNFS.hash as jest.Mock).mockResolvedValue('c'.repeat(64));
  await expect(
    verifyCatalogDownload({...model, hash: sha}, '/app/x'),
  ).rejects.toThrow('SHA-256');
});
it('rejects truncated downloads before hashing and verifies projectors by pinned file identity', async () => {
  (RNFS.stat as jest.Mock).mockResolvedValue({size: 122});
  await expect(
    verifyCatalogDownload(
      {
        ...model,
        catalog: undefined,
        hfModelFile: {
          rfilename: 'mmproj.gguf',
          lfs: {oid: sha, size: 123, pointerSize: 0},
        },
      },
      '/app/x',
    ),
  ).rejects.toThrow('size');
  expect(RNFS.hash).not.toHaveBeenCalled();
});
it('preserves legacy and imported files without claiming a publisher hash', async () => {
  expect(
    await verifyCatalogDownload({downloadUrl: ''} as Model, '/app/x'),
  ).toBeUndefined();
  expect(RNFS.stat).not.toHaveBeenCalled();
});
