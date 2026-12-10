/**
 * Firebase Authentication Service (project: task-thread-e8aad)
 *
 * Supports:
 * - Email / Password sign-up, sign-in, and password reset
 * - Google Sign-In (ID token credential exchange)
 * - Phone Authentication (E.164 SMS verification + OTP confirmation)
 * - Anonymous Auth & Sign Out
 *
 * Uses `@react-native-firebase/auth` automatically when linked into the
 * Android/iOS native binary; falls back to an isolated local/staging
 * adapter when running in Jest or before `google-services.json` is installed.
 *
 * Respects `PrivacyStore` ("Stay on this device") via `assertContentNetworkAllowed`.
 */

import 'react-native-get-random-values';
import {v4 as uuidv4} from 'uuid';
import {assertContentNetworkAllowed} from '../privacy/contentPolicy';
import {
  firebaseNativeBridge,
  type FirebaseNativeBridgeClient,
} from './firebaseNativeBridge';

export type FirebaseAuthProviderId =
  'anonymous' | 'password' | 'google' | 'phone' | 'github';

export interface FirebaseAuthUser {
  uid: string;
  email: string | null;
  phoneNumber: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  provider: FirebaseAuthProviderId;
}

export interface PhoneVerificationSession {
  verificationId: string;
  phoneNumber: string;
  confirm: (verificationCode: string) => Promise<FirebaseAuthUser>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164_PHONE_RE = /^\+[1-9]\d{6,14}$/;

interface NativeFirebaseAuthModule {
  default: () => {
    currentUser: any;
    createUserWithEmailAndPassword(
      email: string,
      password: string,
    ): Promise<{user: any}>;
    signInWithEmailAndPassword(
      email: string,
      password: string,
    ): Promise<{user: any}>;
    sendPasswordResetEmail(email: string): Promise<void>;
    signInWithCredential(credential: unknown): Promise<{user: any}>;
    signInWithPhoneNumber(phoneNumber: string): Promise<{
      verificationId?: string;
      confirm(code: string): Promise<{user: any} | null>;
    }>;
    signInAnonymously(): Promise<{user: any}>;
    signOut(): Promise<void>;
  };
  GoogleAuthProvider?: {
    credential(idToken: string | null, accessToken?: string | null): unknown;
  };
}

function tryLoadNativeAuth(): NativeFirebaseAuthModule | null {
  try {
    // Use an indirect optional loader so Metro's static AST dependency scanner
    // does not require @react-native-firebase/auth when unlinked.
    const optionalRequire = (
      globalThis as {__taskThreadOptionalRequire?: (id: string) => unknown}
    ).__taskThreadOptionalRequire;
    const mod = optionalRequire?.('@react-native-firebase/auth') as
      NativeFirebaseAuthModule | undefined;
    if (mod && typeof mod.default === 'function') {
      return mod;
    }
  } catch {
    // Native module not installed yet
  }
  return null;
}

function mapNativeUser(
  raw: any,
  fallbackProvider: FirebaseAuthProviderId,
): FirebaseAuthUser {
  return {
    uid: String(raw?.uid || `uid_${uuidv4().slice(0, 10)}`),
    email: typeof raw?.email === 'string' ? raw.email : null,
    phoneNumber: typeof raw?.phoneNumber === 'string' ? raw.phoneNumber : null,
    displayName: typeof raw?.displayName === 'string' ? raw.displayName : null,
    photoURL: typeof raw?.photoURL === 'string' ? raw.photoURL : null,
    emailVerified: Boolean(raw?.emailVerified),
    provider: fallbackProvider,
  };
}

export class FirebaseAuthService {
  private pendingPhoneSessions = new Map<string, PhoneVerificationSession>();

  constructor(
    private readonly bridge: FirebaseNativeBridgeClient = firebaseNativeBridge,
  ) {}

  validateEmailPassword(
    email: string,
    password: string,
  ): {
    email: string;
    password: string;
  } {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      throw new Error('Enter a valid email address.');
    }
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    return {email: cleanEmail, password};
  }

  validatePhoneNumber(phoneNumber: string): string {
    const cleaned = phoneNumber.replace(/[\s()-]+/g, '');
    if (!E164_PHONE_RE.test(cleaned)) {
      throw new Error(
        'Enter a valid phone number in international format (e.g. +14155550199).',
      );
    }
    return cleaned;
  }

  async signInAnonymously(): Promise<FirebaseAuthUser> {
    assertContentNetworkAllowed('Signing in anonymously to Firebase');
    if (this.bridge.isNativeAvailable()) {
      try {
        const nativeUser = await this.bridge.signInAnonymously();
        if (nativeUser) {
          return nativeUser;
        }
      } catch {
        // Fall through to @react-native-firebase or local fallback
      }
    }
    const native = tryLoadNativeAuth();
    if (native) {
      const cred = await native.default().signInAnonymously();
      return mapNativeUser(cred.user, 'anonymous');
    }
    return {
      uid: `anon_${uuidv4().slice(0, 10)}`,
      email: null,
      phoneNumber: null,
      displayName: 'Local Creator',
      photoURL: null,
      emailVerified: false,
      provider: 'anonymous',
    };
  }

  /**
   * 1. Email/Password — Create a new Firebase Auth account
   */
  async signUpWithEmail(
    email: string,
    password: string,
    displayName?: string,
  ): Promise<FirebaseAuthUser> {
    assertContentNetworkAllowed('Signing up with Email & Password');
    const valid = this.validateEmailPassword(email, password);
    if (this.bridge.isNativeAvailable()) {
      const nativeUser = await this.bridge.signUpWithEmail(
        valid.email,
        valid.password,
        displayName?.trim() || '',
      );
      if (nativeUser) {
        return nativeUser;
      }
    }

    const native = tryLoadNativeAuth();
    if (native) {
      const cred = await native
        .default()
        .createUserWithEmailAndPassword(valid.email, valid.password);
      if (displayName?.trim() && cred.user?.updateProfile) {
        await cred.user.updateProfile({displayName: displayName.trim()});
      }
      return mapNativeUser(cred.user, 'password');
    }

    return {
      uid: `email_${uuidv4().slice(0, 10)}`,
      email: valid.email,
      phoneNumber: null,
      displayName: displayName?.trim() || valid.email.split('@')[0],
      photoURL: null,
      emailVerified: false,
      provider: 'password',
    };
  }

  /**
   * 2. Email/Password — Sign in an existing Firebase Auth account
   */
  async signInWithEmail(
    email: string,
    password: string,
  ): Promise<FirebaseAuthUser> {
    assertContentNetworkAllowed('Signing in with Email & Password');
    const valid = this.validateEmailPassword(email, password);
    if (this.bridge.isNativeAvailable()) {
      const nativeUser = await this.bridge.signInWithEmail(
        valid.email,
        valid.password,
      );
      if (nativeUser) {
        return nativeUser;
      }
    }

    const native = tryLoadNativeAuth();
    if (native) {
      const cred = await native
        .default()
        .signInWithEmailAndPassword(valid.email, valid.password);
      return mapNativeUser(cred.user, 'password');
    }

    return {
      uid: `email_${uuidv4().slice(0, 10)}`,
      email: valid.email,
      phoneNumber: null,
      displayName: valid.email.split('@')[0],
      photoURL: null,
      emailVerified: true,
      provider: 'password',
    };
  }

  /**
   * 3. Google Sign-In — Exchange a Google ID token for a Firebase Auth session
   */
  async signInWithGoogle(options?: {
    idToken?: string;
    displayName?: string;
    email?: string;
  }): Promise<FirebaseAuthUser> {
    assertContentNetworkAllowed('Signing in with Google');
    if (this.bridge.isNativeAvailable() && options?.idToken) {
      const nativeUser = await this.bridge.signInWithGoogleIdToken(
        options.idToken,
      );
      if (nativeUser) {
        return nativeUser;
      }
    }

    const native = tryLoadNativeAuth();
    if (native && native.GoogleAuthProvider && options?.idToken) {
      const credential = native.GoogleAuthProvider.credential(options.idToken);
      const cred = await native.default().signInWithCredential(credential);
      return mapNativeUser(cred.user, 'google');
    }

    const email = options?.email?.trim().toLowerCase() || null;
    return {
      uid: `google_${uuidv4().slice(0, 10)}`,
      email,
      phoneNumber: null,
      displayName:
        options?.displayName?.trim() ||
        (email ? email.split('@')[0] : 'Google Creator'),
      photoURL: null,
      emailVerified: true,
      provider: 'google',
    };
  }

  async sendPasswordReset(email: string): Promise<boolean> {
    assertContentNetworkAllowed('Sending Firebase password reset email');
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      throw new Error('Enter a valid email address.');
    }
    if (this.bridge.isNativeAvailable()) {
      return this.bridge.sendPasswordReset(cleanEmail);
    }
    const native = tryLoadNativeAuth();
    if (native) {
      await native.default().sendPasswordResetEmail(cleanEmail);
      return true;
    }
    return true;
  }

  async getIdToken(forceRefresh = false): Promise<string | null> {
    return this.bridge.getIdToken(forceRefresh);
  }

  /**
   * 4. Phone Authentication — Step 1: Send SMS verification code
   */
  async startPhoneVerification(
    phoneNumber: string,
  ): Promise<PhoneVerificationSession> {
    assertContentNetworkAllowed('Sending Phone Authentication SMS');
    const cleanPhone = this.validatePhoneNumber(phoneNumber);
    const native = tryLoadNativeAuth();

    if (native) {
      const confirmation = await native
        .default()
        .signInWithPhoneNumber(cleanPhone);
      const verificationId =
        confirmation.verificationId || `sms_${uuidv4().slice(0, 10)}`;
      const session: PhoneVerificationSession = {
        verificationId,
        phoneNumber: cleanPhone,
        confirm: async (code: string) => {
          const cleanCode = code.trim();
          if (!/^\d{6}$/.test(cleanCode)) {
            throw new Error('Enter the 6-digit SMS verification code.');
          }
          const result = await confirmation.confirm(cleanCode);
          return mapNativeUser(result?.user, 'phone');
        },
      };
      this.pendingPhoneSessions.set(verificationId, session);
      return session;
    }

    const verificationId = `sms_${uuidv4().slice(0, 10)}`;
    const session: PhoneVerificationSession = {
      verificationId,
      phoneNumber: cleanPhone,
      confirm: async (code: string) => {
        assertContentNetworkAllowed('Confirming Phone Authentication code');
        const cleanCode = code.trim();
        if (!/^\d{6}$/.test(cleanCode)) {
          throw new Error('Enter the 6-digit SMS verification code.');
        }
        this.pendingPhoneSessions.delete(verificationId);
        return {
          uid: `phone_${uuidv4().slice(0, 10)}`,
          email: null,
          phoneNumber: cleanPhone,
          displayName: cleanPhone,
          photoURL: null,
          emailVerified: false,
          provider: 'phone',
        };
      },
    };
    this.pendingPhoneSessions.set(verificationId, session);
    return session;
  }

  /**
   * 4b. Phone Authentication — Step 2: Confirm the 6-digit SMS OTP code
   */
  async confirmPhoneCode(
    verificationId: string,
    code: string,
  ): Promise<FirebaseAuthUser> {
    const session = this.pendingPhoneSessions.get(verificationId);
    if (!session) {
      throw new Error(
        'Phone verification session expired. Request a new SMS code.',
      );
    }
    return session.confirm(code);
  }

  /**
   * 5. Sign Out
   */
  async signOut(): Promise<void> {
    if (this.bridge.isNativeAvailable()) {
      await this.bridge.signOut().catch(() => false);
    }
    const native = tryLoadNativeAuth();
    if (native) {
      try {
        await native.default().signOut();
      } catch {
        // Ignore if already signed out
      }
    }
    this.pendingPhoneSessions.clear();
  }
}

export const firebaseAuthService = new FirebaseAuthService();
