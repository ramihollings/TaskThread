/**
 * Cloud Firestore Client Repository
 *
 * Uses `@react-native-firebase/firestore` when linked into the native Android/iOS
 * binary, with explicit errors when no transport can acknowledge a write.
 *
 * Document schemas match `firebase/firestore.rules`:
 * - `users/{uid}`
 * - `spaces/{spaceId}`
 * - `hub_items/{itemId}`
 * - `projects/{projectId}`
 */

import {assertContentNetworkAllowed} from '../privacy/contentPolicy';
import {
  firebaseNativeBridge,
  type FirebaseNativeBridgeClient,
} from './firebaseNativeBridge';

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
        set(
          data: Record<string, unknown>,
          opts?: {merge?: boolean},
        ): Promise<void>;
        get(): Promise<{
          exists: boolean;
          data(): Record<string, unknown> | undefined;
        }>;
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
      NativeFirestoreModule | undefined;
    if (mod && typeof mod.default === 'function') {
      return mod;
    }
  } catch {
    // Native Firestore module not linked yet
  }
  return null;
}

export class FirestoreDatabaseService {
  constructor(
    private readonly bridge: FirebaseNativeBridgeClient = firebaseNativeBridge,
  ) {}

  async saveUserProfile(profile: FirestoreUserProfileDoc): Promise<void> {
    assertContentNetworkAllowed('Saving user profile to Firestore');
    if (this.bridge.isNativeAvailable()) {
      if (
        !(await this.bridge.firestoreSetDoc('users', profile.uid, {...profile}))
      )
        throw new Error('Firebase did not confirm the write.');
      return;
    }
    const native = tryLoadNativeFirestore();
    if (!native) {
      throw new Error('Firestore is unavailable in this build.');
    }
    await native
      .default()
      .collection('users')
      .doc(profile.uid)
      .set({...profile}, {merge: true});
  }

  async getUserProfile(uid: string): Promise<FirestoreUserProfileDoc | null> {
    assertContentNetworkAllowed('Reading user profile from Firestore');
    if (this.bridge.isNativeAvailable()) {
      try {
        return await this.bridge.firestoreGetDoc<FirestoreUserProfileDoc>(
          'users',
          uid,
        );
      } catch {
        // Fall back gracefully
      }
    }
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
    if (this.bridge.isNativeAvailable()) {
      if (!(await this.bridge.firestoreSetDoc(collection, docId, payload)))
        throw new Error('Firebase did not confirm the write.');
      return;
    }
    const native = tryLoadNativeFirestore();
    if (!native) {
      throw new Error('Firestore is unavailable in this build.');
    }
    await native
      .default()
      .collection(collection)
      .doc(docId)
      .set(payload, {merge: true});
  }

  async deleteDocument(
    collection: 'spaces' | 'hub_items' | 'projects',
    docId: string,
  ): Promise<void> {
    assertContentNetworkAllowed(
      `Deleting ${collection}/${docId} from Firestore`,
    );
    if (this.bridge.isNativeAvailable()) {
      if (!(await this.bridge.firestoreDeleteDoc(collection, docId)))
        throw new Error('Firebase did not confirm the write.');
      return;
    }
    const native = tryLoadNativeFirestore();
    if (!native) {
      throw new Error('Firestore is unavailable in this build.');
    }
    await native.default().collection(collection).doc(docId).delete();
  }
}

export const firestoreDatabaseService = new FirestoreDatabaseService();
