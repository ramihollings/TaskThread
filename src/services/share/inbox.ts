import * as RNFS from '@dr.pogodin/react-native-fs';
import NativeShareInbox from '../../specs/NativeShareInbox';
import {openWorkspaceChat} from '../workspace/openWorkspaceChat';
import {ROUTES} from '../../utils/navigationConstants';

export interface SharedItem {
  id: string;
  kind: 'text' | 'document' | 'audio' | 'error';
  name: string;
  uri: string;
  text: string;
  type: string;
  size: number;
  error: string;
}
export function validateSharedItem(value: unknown): SharedItem {
  const item = value as SharedItem;
  if (
    !item ||
    !/^[a-f0-9-]{36}$/.test(item.id) ||
    !['text', 'document', 'audio', 'error'].includes(item.kind) ||
    ['name', 'uri', 'text', 'type', 'error'].some(
      key =>
        typeof (item as unknown as Record<string, unknown>)[key] !== 'string',
    ) ||
    item.name.length > 200 ||
    item.text.length > 100_000 ||
    !Number.isFinite(item.size) ||
    item.size < 0 ||
    item.size > 256 * 1024 * 1024
  ) {
    throw new Error('A shared item is invalid. Share the original again.');
  }
  if (item.kind === 'document' || item.kind === 'audio') {
    const expected = `${RNFS.CachesDirectoryPath}/thread-shares/${item.id}/`;
    if (
      !item.uri.startsWith(expected) ||
      !/^shared\.[a-z0-9]{1,8}$/.test(item.uri.slice(expected.length))
    ) {
      throw new Error('The shared file is outside the local inbox.');
    }
    if (item.kind === 'document' && item.size > 20 * 1024 * 1024) {
      throw new Error('Shared documents must be no larger than 20 MiB.');
    }
  }
  return item;
}
export async function readPendingShares(): Promise<SharedItem[]> {
  if (!NativeShareInbox) {
    return [];
  }
  const items = await NativeShareInbox.getPendingShares();
  if (!Array.isArray(items) || items.length > 5) {
    throw new Error('The share inbox could not be read.');
  }
  return items.map(validateSharedItem);
}
export async function dismissSharedItem(id: string): Promise<void> {
  if (!/^[a-f0-9-]{36}$/.test(id)) {
    throw new Error('Invalid shared-item identifier.');
  }
  await NativeShareInbox?.dismissShare(id);
}
/** Explicit review action only. Text opens a draft; files enter local stores. */
export async function importSharedItem(
  item: SharedItem,
  editedText: string,
  navigate: (route: string, params?: any) => void,
): Promise<void> {
  validateSharedItem(item);
  if (item.kind === 'error') {
    throw new Error(item.error || 'This share cannot be imported.');
  }
  if (item.kind === 'text') {
    if (!editedText.trim() || editedText.length > 100_000) {
      throw new Error('Shared text must contain 1 to 100,000 characters.');
    }
    await openWorkspaceChat({prompt: editedText}, navigate);
  } else if (item.kind === 'document') {
    const {documentStore} =
      require('../../store/DocumentStore') as typeof import('../../store/DocumentStore');
    const record = await documentStore.importDocument({
      uri: item.uri,
      name: item.name,
      type: item.type,
      size: item.size,
    });
    navigate(ROUTES.DOCUMENTS, {documentId: record.id});
  } else {
    const {meetingStore} =
      require('../../store/MeetingStore') as typeof import('../../store/MeetingStore');
    const meetingId = await meetingStore.importSharedAudio({
      uri: item.uri,
      name: item.name,
      size: item.size,
    });
    navigate(ROUTES.CAPTURE, {meetingId});
  }
}
