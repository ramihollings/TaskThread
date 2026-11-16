import * as RNFS from '@dr.pogodin/react-native-fs';
import native from '../../../specs/NativeShareInbox';
import {
  importSharedItem,
  readPendingShares,
  validateSharedItem,
  type SharedItem,
} from '../inbox';
import {openWorkspaceChat} from '../../workspace/openWorkspaceChat';
import {documentStore} from '../../../store/DocumentStore';
import {meetingStore} from '../../../store/MeetingStore';

jest.mock('../../../specs/NativeShareInbox', () => ({
  __esModule: true,
  default: {getPendingShares: jest.fn(), dismissShare: jest.fn()},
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
beforeEach(() => {
  jest.clearAllMocks();
});

it('reads pending shares without importing files or sending text', async () => {
  (native!.getPendingShares as jest.Mock).mockResolvedValue([item()]);
  expect(await readPendingShares()).toHaveLength(1);
  expect(openWorkspaceChat).not.toHaveBeenCalled();
  expect(documentStore.importDocument).not.toHaveBeenCalled();
  expect(meetingStore.importSharedAudio).not.toHaveBeenCalled();
});
it('opens only the explicitly edited text as a draft', async () => {
  const navigate = jest.fn();
  await importSharedItem(item(), 'Reviewed words', navigate);
  expect(openWorkspaceChat).toHaveBeenCalledWith(
    {prompt: 'Reviewed words'},
    navigate,
  );
  expect(native!.dismissShare).not.toHaveBeenCalled();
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
