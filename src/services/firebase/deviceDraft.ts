import {assertContentNetworkAllowed} from '../privacy/contentPolicy';
import {firebaseNativeBridge as bridge} from './firebaseNativeBridge';

export const DRAFT_LIMIT = 4000;
export type DeviceDraft = {text: string; revision: number; updatedAt: number};

async function verifyAccount(uid: string) {
  assertContentNetworkAllowed('Draft sharing');
  const {initialized, currentUser} = await bridge.getStatus();
  assertContentNetworkAllowed('Draft sharing');
  if (
    !uid ||
    uid.includes('/') ||
    !initialized ||
    currentUser?.uid !== uid ||
    currentUser.provider === 'anonymous'
  ) {
    throw new Error('Sign in on this phone to share drafts.');
  }
}

// A revision of zero represents a missing document. A cleared draft keeps its
// revision so a phone with an older copy cannot accidentally restore it.
export async function deviceDraft(
  uid: string,
  change?: Pick<DeviceDraft, 'revision' | 'text'>,
): Promise<DeviceDraft> {
  await verifyAccount(uid);
  const path = 'users/' + uid + '/handoff';
  let draft: DeviceDraft;
  if (change) {
    if (change.text.length > DRAFT_LIMIT) throw new Error('Draft too long');
    draft = {
      text: change.text,
      revision: change.revision + 1,
      updatedAt: Date.now(),
    };
    if (!(await bridge.firestoreSetDoc(path, 'draft', draft)))
      throw new Error('Draft not saved');
  } else {
    draft = (await bridge.firestoreGetDoc<DeviceDraft>(path, 'draft')) ?? {
      text: '',
      revision: 0,
      updatedAt: 0,
    };
    if (
      typeof draft.text !== 'string' ||
      draft.text.length > DRAFT_LIMIT ||
      !Number.isSafeInteger(draft.revision) ||
      draft.revision < 0 ||
      !Number.isFinite(draft.updatedAt)
    ) {
      throw new Error('Invalid draft');
    }
  }
  await verifyAccount(uid);
  return draft;
}
