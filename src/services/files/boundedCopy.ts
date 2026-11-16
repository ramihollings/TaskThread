import native from '../../specs/NativeBoundedFile';
import * as RNFS from '@dr.pogodin/react-native-fs';

/** Native code enforces the byte budget during the copy, independent of provider metadata. */
export async function copyFileBounded(
  source: string,
  destination: string,
  maxBytes: number,
  operationId: string,
  signal?: AbortSignal,
): Promise<number> {
  const adapter = native;
  if (!adapter) {
    throw new Error(
      'Safe file importing requires an updated native app build.',
    );
  }
  if (signal?.aborted) {
    throw new Error('File import cancelled.');
  }
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    maxBytes > 256 * 1024 * 1024 ||
    !/^[a-zA-Z0-9-]{1,120}$/.test(operationId)
  ) {
    throw new Error('Invalid file import limits or identifier.');
  }
  const cancel = () => {
    adapter.cancelCopy(operationId).catch(() => {});
  };
  signal?.addEventListener('abort', cancel);
  try {
    const size = await adapter.copyFile(
      source,
      destination,
      maxBytes,
      operationId,
    );
    if (signal?.aborted) {
      // A resolved copy proves this operation exclusively created the destination.
      // Never run this cleanup on a native rejection: O_EXCL may have protected a pre-existing file.
      try {
        await RNFS.unlink(destination);
      } catch {
        throw new Error(
          'Import cancelled, but its completed temporary copy could not be removed. Free storage and retry.',
        );
      }
      throw new Error('File import cancelled.');
    }
    if (!Number.isSafeInteger(size) || size < 1 || size > maxBytes) {
      throw new Error('Imported file exceeds its size limit or is empty.');
    }
    return size;
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}
