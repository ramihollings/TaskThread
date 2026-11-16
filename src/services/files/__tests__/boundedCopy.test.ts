import native from '../../../specs/NativeBoundedFile';
import {copyFileBounded} from '../boundedCopy';
import * as RNFS from '@dr.pogodin/react-native-fs';
jest.mock('../../../specs/NativeBoundedFile', () => ({
  __esModule: true,
  default: {
    copyFile: jest.fn(),
    cancelCopy: jest.fn().mockResolvedValue(undefined),
  },
}));
beforeEach(() => {
  jest.clearAllMocks();
});
it('passes a hard byte budget and rejects cancellation before touching the source', async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(
    copyFileBounded(
      'content://source/file',
      '/owned/file',
      100,
      'doc-test',
      controller.signal,
    ),
  ).rejects.toThrow('cancelled');
  expect(native!.copyFile).not.toHaveBeenCalled();
});
it('waits for the native worker to settle after cancellation before caller cleanup', async () => {
  const controller = new AbortController();
  let finish!: (size: number) => void;
  (native!.copyFile as jest.Mock).mockImplementation(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }),
  );
  const result = copyFileBounded(
    'content://source/file',
    '/owned/file',
    100,
    'doc-test',
    controller.signal,
  );
  controller.abort();
  expect(native!.cancelCopy).toHaveBeenCalledWith('doc-test');
  finish(50);
  await expect(result).rejects.toThrow('cancelled');
  expect(RNFS.unlink).toHaveBeenCalledWith('/owned/file');
});
it('does not unlink an existing destination that the native exclusive-create guard refused', async () => {
  (native!.copyFile as jest.Mock).mockRejectedValue(new Error('File exists'));
  await expect(
    copyFileBounded('/source', '/owned/file', 100, 'doc-test'),
  ).rejects.toThrow('File exists');
  expect(RNFS.unlink).not.toHaveBeenCalled();
});
it('refuses invalid limits and inconsistent native results', async () => {
  await expect(
    copyFileBounded('/source', '/owned/file', Infinity, 'doc-test'),
  ).rejects.toThrow('limits');
  (native!.copyFile as jest.Mock).mockResolvedValue(101);
  await expect(
    copyFileBounded('/source', '/owned/file', 100, 'doc-test'),
  ).rejects.toThrow('size limit');
  (native!.copyFile as jest.Mock).mockResolvedValue(80);
  expect(await copyFileBounded('/source', '/owned/file', 100, 'doc-test')).toBe(
    80,
  );
  expect(native!.copyFile).toHaveBeenLastCalledWith(
    '/source',
    '/owned/file',
    100,
    'doc-test',
  );
});
