/**
 * Cloud Firestore Client Repository (project: task-thread-e8aad)
 *
 * Uses `@react-native-firebase/firestore` when linked into the native Android/iOS
 * binary, with a clean no-op fallback when running offline or in Jest.
 *
 * Document schemas match `firebase/firestore.rules`:
 * - `users/{uid}`
 * - `spaces/{spaceId}`
 * - `hub_items/{itemId}`
 * - `projects/{projectId}`
 */

import {assertContentNetworkAllowed} from '../privacy/contentPolicy';

export interface FirestoreUserProfileDoc {
  uid: string;
  displayName: string;
  handle: string;
  provider: 'anonymous' | 'password' | 'google' | 'phone' | 'github';
  email: string | null;
  phoneNumber: string | null;
  updatedAt: number;
}

interface NativeFirestoreModule {
  default: () => {
    collection(path: string): {
      doc(id: string): {
        set(data: Record<string, unknown>, opts?: {merge?: boolean}): Promise<void>;
        get(): Promise<{exists: boolean; data(): Record<string, unknown> | undefined}>;
        delete(): Promise<void>;
      };
    };
  };
}

function tryLoadNativeFirestore(): NativeFirestoreModule | null {
  try {
    const optionalRequire = (
      globalThis as {__taskThreadOptionalRequire?: (id: string) => unknown}
    ).__taskThreadOptionalRequire;
    const mod = optionalRequire?.('@react-native-firebase/firestore') as
      | NativeFirestoreModule
      | undefined;
    if (mod && typeof mod.default === 'function') {
      return mod;
    }
  } catch {
    // Native Firestore module not linked yet
  }
  return null;
}

export class FirestoreDatabaseService {
  async saveUserProfile(profile: FirestoreUserProfileDoc): Promise<void> {
    assertContentNetworkAllowed('Saving user profile to Firestore');
    const native = tryLoadNativeFirestore();
    if (!native) {
      return;
    }
    await native
      .default()
      .collection('users')
      .doc(profile.uid)
      .set({...profile}, {merge: true});
  }

  async getUserProfile(uid: string): Promise<FirestoreUserProfileDoc | null> {
    assertContentNetworkAllowed('Reading user profile from Firestore');
    const native = tryLoadNativeFirestore();
    if (!native) {
      return null;
    }
    const snap = await native.default().collection('users').doc(uid).get();
    if (!snap.exists) {
      return null;
    }
    return (snap.data() as unknown as FirestoreUserProfileDoc) ?? null;
  }

  async upsertDocument(
    collection: 'spaces' | 'hub_items' | 'projects',
    docId: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    assertContentNetworkAllowed(`Syncing ${collection} to Firestore`);
    const native = tryLoadNativeFirestore();
    if (!native) {
      return;
    }
    await native
      .default()
      .collection(collection)
      .doc(docId)
      .set(payload, {merge: true});
  }
}

export const firestoreDatabaseService = new FirestoreDatabaseService();
