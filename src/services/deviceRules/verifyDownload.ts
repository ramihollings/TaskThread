import * as RNFS from '@dr.pogodin/react-native-fs';
import type {Model} from '../../utils/types';

// Verify pinned bytes before admitting a new catalog download to inference.
// This is separate from Model.hash, which is a persisted observation and must
// never be mistaken for the publisher's expected identity.
export async function verifyCatalogDownload(
  model: Model,
  path: string,
): Promise<string | undefined> {
  const pinned = /\/resolve\/[a-f0-9]{40}\//i.test(model.downloadUrl);
  const expected =
    model.catalog?.sha256 || (pinned ? model.hfModelFile?.lfs?.oid : undefined);
  if (!expected) {
    return undefined;
  }
  if (!/^[a-f0-9]{64}$/i.test(expected) || !pinned) {
    throw new Error(
      'The model catalog download identity is invalid. Refresh the catalog before downloading.',
    );
  }
  const stat = await RNFS.stat(path);
  if (Number(stat.size) !== model.size) {
    throw new Error(
      'Model download has the wrong size. Delete the incomplete file and download it again.',
    );
  }
  const actual = await RNFS.hash(path, 'sha256');
  if (actual.toLowerCase() !== expected.toLowerCase()) {
    throw new Error(
      'Model download failed SHA-256 verification. Delete it and download it again.',
    );
  }
  return actual;
}
