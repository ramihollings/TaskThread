import {interests} from '../../interests/store';
import * as RNFS from '@dr.pogodin/react-native-fs';
import native from '../../../specs/NativeShareInbox';
import {
  importSharedItem,
  readPendingShares,
  readSharedImage,
  validateSharedItem,
  type SharedItem,
} from '../inbox';
import {openWorkspaceChat} from '../../workspace/openWorkspaceChat';
import {documentStore} from '../../../store/DocumentStore';
import {meetingStore} from '../../../store/MeetingStore';

jest.mock('../../../specs/NativeShareInbox', () => ({
  __esModule: true,
  default: {
    readImageText: jest.fn(),
    saveKnotPreview: jest.fn(),
    removeKnotPreview: jest.fn(),
    getPendingShares: jest.fn(),
    dismissShare: jest.fn(),
  },
}));
jest.mock('../../workspace/openWorkspaceChat', () => ({
  openWorkspaceChat: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../../store/DocumentStore', () => ({
  documentStore: {importDocument: jest.fn().mockResolvedValue({id: 'doc-one'})},
}));
jest.mock('../../../store/MeetingStore', () => ({
  meetingStore: {importSharedAudio: jest.fn().mockResolvedValue('meeting-one')},
}));
const id = '12345678-1234-1234-1234-123456789abc';
const item = (changes: Partial<SharedItem> = {}): SharedItem => ({
  id,
  kind: 'text',
  name: 'Shared text',
  uri: '',
  text: 'My notes',
  type: 'text/plain',
  size: 8,
  error: '',
  ...changes,
});
let sequence = 0;
beforeEach(() => {
  jest.clearAllMocks();
  jest
    .spyOn(jest.requireMock<{v4: () => string}>('uuid'), 'v4')
    .mockImplementation(
      () => '12345678-1234-1234-1234-' + String(++sequence).padStart(12, '0'),
    );
});
afterEach(() => {
  jest.restoreAllMocks();
});

it('reads pending shares without importing files or sending text', async () => {
  (native!.getPendingShares as jest.Mock).mockResolvedValue([item()]);
  expect(await readPendingShares()).toHaveLength(1);
  expect(openWorkspaceChat).not.toHaveBeenCalled();
  expect(documentStore.importDocument).not.toHaveBeenCalled();
  expect(meetingStore.importSharedAudio).not.toHaveBeenCalled();
});
it('rejects external or traversal paths before any local-store call', async () => {
  const navigate = jest.fn();
  for (const uri of [
    '/other/private.pdf',
    `${RNFS.CachesDirectoryPath}/thread-shares/${id}/../secret.pdf`,
    'https://host/private.pdf',
  ]) {
    await expect(
      importSharedItem(item({kind: 'document', uri}), '', navigate),
    ).rejects.toThrow('outside');
  }
  expect(documentStore.importDocument).not.toHaveBeenCalled();
});
it('imports documents into the library and opens their actual record', async () => {
  const shared = item({
    kind: 'document',
    uri: `${RNFS.CachesDirectoryPath}/thread-shares/${id}/shared.pdf`,
    name: 'Plan.pdf',
    type: 'application/pdf',
  });
  const navigate = jest.fn();
  await importSharedItem(shared, '', navigate);
  expect(documentStore.importDocument).toHaveBeenCalledWith({
    uri: shared.uri,
    name: 'Plan.pdf',
    type: 'application/pdf',
    size: 8,
  });
  expect(navigate).toHaveBeenCalledWith('Documents', {documentId: 'doc-one'});
});
it('requires persisted original audio before navigating and leaves failures pending', async () => {
  const shared = item({
    kind: 'audio',
    uri: `${RNFS.CachesDirectoryPath}/thread-shares/${id}/shared.wav`,
    name: 'Meeting.wav',
    type: 'audio/wav',
  });
  const navigate = jest.fn();
  (meetingStore.importSharedAudio as jest.Mock).mockRejectedValueOnce(
    new Error('Disk full'),
  );
  await expect(importSharedItem(shared, '', navigate)).rejects.toThrow(
    'Disk full',
  );
  expect(navigate).not.toHaveBeenCalled();
  expect(native!.dismissShare).not.toHaveBeenCalled();
  await importSharedItem(shared, '', navigate);
  expect(navigate).toHaveBeenCalledWith('Capture', {meetingId: 'meeting-one'});
});
it('rejects malformed or oversized payloads and unsupported shares', async () => {
  expect(() => validateSharedItem(item({id: '../escape'}))).toThrow('invalid');
  expect(() => validateSharedItem(item({text: 'a'.repeat(100_001)}))).toThrow(
    'invalid',
  );
  await expect(
    importSharedItem(
      item({kind: 'error', error: 'Unsupported attachment'}),
      '',
      jest.fn(),
    ),
  ).rejects.toThrow('Unsupported attachment');
});

const screenshot = item({
  kind: 'image',
  type: 'image/png',
  text: '',
  name: 'Receipt.png',
  uri: `${RNFS.CachesDirectoryPath}/thread-shares/${id}/shared.png`,
});
it.each([item(), screenshot])(
  'stages reviewed $kind text before any unfinished draft',
  async shared => {
    const navigate = jest.fn();
    await importSharedItem(shared, 'Reviewed words', navigate);
    expect(openWorkspaceChat).toHaveBeenCalledWith(
      {prompt: 'Reviewed words\n\n', promptMode: 'prepend'},
      navigate,
    );
    expect(native!.dismissShare).not.toHaveBeenCalled();
    expect(documentStore.importDocument).not.toHaveBeenCalled();
  },
);
it('reads screenshot text only on request and addresses the native inbox by ID', async () => {
  (native!.getPendingShares as jest.Mock).mockResolvedValue([screenshot]);
  const [pending] = await readPendingShares();
  expect(native!.readImageText).not.toHaveBeenCalled();
  (native!.readImageText as jest.Mock).mockResolvedValue('  Order 43\n');
  expect(await readSharedImage(pending)).toBe('Order 43');
  expect(native!.readImageText).toHaveBeenCalledWith(id);
  expect(openWorkspaceChat).not.toHaveBeenCalled();
  expect(native!.dismissShare).not.toHaveBeenCalled();
});
it('rejects unsupported paths, formats and sizes before OCR', async () => {
  for (const bad of [
    {uri: 'file:///other/shared.png'},
    {type: 'image/svg+xml'},
    {size: 20 * 1024 * 1024 + 1},
  ]) {
    await expect(readSharedImage({...screenshot, ...bad})).rejects.toThrow();
  }
  expect(native!.readImageText).not.toHaveBeenCalled();
});
it('does not silently truncate, save or send empty or oversized OCR output', async () => {
  for (const text of ['  ', 'x'.repeat(100_001)]) {
    (native!.readImageText as jest.Mock).mockResolvedValue(text);
    await expect(readSharedImage(screenshot)).rejects.toThrow();
  }
  expect(documentStore.importDocument).not.toHaveBeenCalled();
  expect(openWorkspaceChat).not.toHaveBeenCalled();
});
it('saves only the reviewed words to a local document and cleans up the scratch file', async () => {
  const navigate = jest.fn();
  const uri = `${RNFS.CachesDirectoryPath}/thread-shares/${id}/reviewed.txt`;
  await importSharedItem(screenshot, 'Reviewed text', navigate, 'document');
  expect(RNFS.writeFile).toHaveBeenCalledWith(uri, 'Reviewed text', 'utf8');
  expect(documentStore.importDocument).toHaveBeenCalledWith({
    uri,
    name: 'Receipt.txt',
    type: 'text/plain',
  });
  expect(navigate).toHaveBeenCalledWith('Documents', {documentId: 'doc-one'});
  expect(RNFS.unlink).toHaveBeenCalledWith(uri);
  expect(openWorkspaceChat).not.toHaveBeenCalled();
});
it('keeps the original for retry on document import failure', async () => {
  (documentStore.importDocument as jest.Mock).mockRejectedValueOnce(
    new Error('Storage full'),
  );
  await expect(
    importSharedItem(screenshot, 'Reviewed', jest.fn(), 'document'),
  ).rejects.toThrow('Storage full');
  expect(RNFS.unlink).toHaveBeenCalledWith(
    expect.stringMatching(/reviewed\.txt$/),
  );
  expect(native!.dismissShare).not.toHaveBeenCalled();
});
it('saves only reviewed text in Notebook without opening chat', async () => {
  const navigate = jest.fn();
  await importSharedItem(item(), 'Reviewed link #read', navigate, 'note');
  expect(interests.data.notes[0].text).toBe('Reviewed link #read');
  expect(navigate).not.toHaveBeenCalled();
  await expect(
    importSharedItem(item(), 'x'.repeat(4001), navigate, 'note'),
  ).rejects.toThrow();
});
it('keeps only the approved excerpt from a shared document and still validates its inbox location', async () => {
  const doc = item({
    kind: 'document',
    uri: RNFS.CachesDirectoryPath + '/thread-shares/' + id + '/shared.pdf',
    name: 'Notes.pdf',
    type: 'application/pdf',
  });
  const text = 'File · Notes.pdf\nWater level rose.\n#oceans';
  const navigate = jest.fn();
  await importSharedItem(doc, text, navigate, 'note');
  expect(interests.data.notes[0].text).toBe(text);
  expect(documentStore.importDocument).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
  await expect(
    importSharedItem({...doc, uri: '/other/file.pdf'}, text, navigate, 'note'),
  ).rejects.toThrow('outside');
});

it('rolls back a preview if the active review changes during encoding', async () => {
  const request = new AbortController();
  const previous = interests.data.notes;
  jest
    .mocked(native!.saveKnotPreview)
    .mockImplementationOnce(async (_id, noteId) => {
      request.abort();
      return 'file:///private/knot-previews/' + noteId + '/preview.jpg';
    });
  await expect(
    importSharedItem(
      screenshot,
      'Changed account',
      jest.fn(),
      'note',
      request.signal,
    ),
  ).rejects.toThrow('Review the image again');
  expect(native!.removeKnotPreview).toHaveBeenCalledWith(
    jest.mocked(native!.saveKnotPreview).mock.calls[0][1],
  );
  expect(interests.data.notes).toBe(previous);
});
it('saves the approved image only for an active opt-in and keeps the knot free of paths', async () => {
  const request = new AbortController();
  jest
    .mocked(native!.saveKnotPreview)
    .mockImplementationOnce(
      async (_id, noteId) =>
        'file:///private/knot-previews/' + noteId + '/preview.jpg',
    );
  await importSharedItem(screenshot, 'Screenshot', jest.fn(), 'note');
  expect(native!.saveKnotPreview).not.toHaveBeenCalled();
  await importSharedItem(
    screenshot,
    'Yellow bird',
    jest.fn(),
    'note',
    request.signal,
  );
  const note = interests.data.notes[0];
  expect(note).toEqual({
    text: 'Yellow bird',
    id: expect.any(String),
    updated: expect.any(Number),
  });
  expect(native!.saveKnotPreview).toHaveBeenCalledWith(id, note.id, note.text);
});
