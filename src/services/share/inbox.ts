import {v4 as uuid} from 'uuid';
import {keepKnotPreview} from './previews';
import {interests} from '../interests/store';
import * as RNFS from '@dr.pogodin/react-native-fs';
import NativeShareInbox from '../../specs/NativeShareInbox';
import type {DocumentImport} from '../documents/types';
import {openWorkspaceChat} from '../workspace/openWorkspaceChat';
import {ROUTES} from '../../utils/navigationConstants';

export interface SharedItem {
  id: string;
  kind: 'text' | 'image' | 'document' | 'audio' | 'error';
  name: string;
  uri: string;
  text: string;
  type: string;
  size: number;
  error: string;
}

type Navigate = (route: string, params?: any) => void;
const inboxPath = (id: string) =>
  `${RNFS.CachesDirectoryPath}/thread-shares/${id}/`;

export function validateSharedItem(value: unknown): SharedItem {
  const item = value as SharedItem;
  if (
    !item ||
    !/^[a-f0-9-]{36}$/.test(item.id) ||
    !['text', 'image', 'document', 'audio', 'error'].includes(item.kind) ||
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
  if (item.kind !== 'text' && item.kind !== 'error') {
    const expected = inboxPath(item.id);
    const filename = item.uri.slice(expected.length);
    if (
      !item.uri.startsWith(expected) ||
      !/^shared\.[a-z0-9]{1,8}$/.test(filename)
    ) {
      throw new Error('The shared file is outside the local inbox.');
    }
    if (
      item.kind === 'image' &&
      (!/^shared\.(png|jpg|webp)$/.test(filename) ||
        !/^image\/(png|jpeg|webp)$/.test(item.type))
    ) {
      throw new Error('Share a PNG, JPEG or WebP image.');
    }
    if (item.kind !== 'audio' && item.size > 20 * 1024 * 1024) {
      throw new Error(
        'Shared images and documents must be no larger than 20 MiB.',
      );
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

export async function readSharedImage(item: SharedItem): Promise<string> {
  if (
    validateSharedItem(item).kind !== 'image' ||
    !NativeShareInbox?.readImageText
  ) {
    throw new Error('Image reading is unavailable. Enter the text below.');
  }
  const text = (await NativeShareInbox.readImageText(item.id)).trim();
  if (!text)
    throw new Error(
      'No text found. Try a clearer image or enter the text below.',
    );
  if (text.length > 100_000)
    throw new Error('Too much text. Crop the image and share it again.');
  return text;
}

async function saveDocument(file: DocumentImport, navigate: Navigate) {
  const {documentStore} =
    require('../../store/DocumentStore') as typeof import('../../store/DocumentStore');
  const record = await documentStore.importDocument(file);
  navigate(ROUTES.DOCUMENTS, {documentId: record.id});
}

/** Import reviewed text only. The image itself never enters the document library. */
async function saveText(item: SharedItem, text: string, navigate: Navigate) {
  const uri = inboxPath(item.id) + 'reviewed.txt';
  const title =
    item.kind === 'image'
      ? item.name.replace(/\.(png|jpe?g|webp)$/i, '')
      : text.trim().split('\n', 1)[0].replace(/[/\\]/g, ' ').slice(0, 72);
  try {
    await RNFS.writeFile(uri, text, 'utf8');
    await saveDocument(
      {uri, name: (title || 'Shared text') + '.txt', type: 'text/plain'},
      navigate,
    );
  } finally {
    // Dismissal also removes the complete item directory after success.
    await RNFS.unlink(uri).catch(() => undefined);
  }
}

/** Explicit review action only. Opening a draft never sends its contents. */
export async function importSharedItem(
  item: SharedItem,
  editedText: string,
  navigate: Navigate,
  destination: 'draft' | 'document' | 'note' = 'draft',
  previewConsent?: AbortSignal,
): Promise<void> {
  validateSharedItem(item);
  if (item.kind === 'error') {
    throw new Error(item.error || 'This share cannot be imported.');
  }
  if (destination === 'note') {
    if (item.kind === 'audio') throw Error('Choose a text source.');
    if (item.kind === 'image' && previewConsent) {
      const checkReview = () => {
        if (previewConsent.aborted)
          throw new Error('Review the image again before saving.');
      };
      checkReview();
      const noteId = uuid();
      return keepKnotPreview(item.id, noteId, editedText, () => {
        // Account or sync settings may have changed while the preview was encoded.
        checkReview();
        return interests.capture(editedText, noteId);
      });
    }
    await interests.capture(editedText);
    return;
  }
  if (item.kind === 'text' || item.kind === 'image') {
    if (!editedText.trim() || editedText.length > 100_000) {
      throw new Error('Shared text must contain 1 to 100,000 characters.');
    }
    if (destination === 'document') return saveText(item, editedText, navigate);
    await openWorkspaceChat(
      {prompt: editedText + '\n\n', promptMode: 'prepend'},
      navigate,
    );
  } else if (item.kind === 'document') {
    const {uri, name, type, size} = item;
    await saveDocument({uri, name, type, size}, navigate);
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
