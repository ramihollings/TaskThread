import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/**
 * Codegen spec for Task Thread's first-party Native Firebase Bridge.
 *
 * Bridges Firebase Auth, Cloud Firestore, Firebase AI Logic (Gemini 4),
 * Firebase Remote Config, Firebase Crashlytics, Google Analytics for Firebase,
 * and Firebase App Check from Kotlin (`FirebaseBridgeModule.kt`) to JS while
 * returning `null` cleanly in Jest or platforms without the native module.
 */
export interface Spec extends TurboModule {
  getStatusJson(): Promise<string>;
  hasCrashReports(): Promise<boolean>;
  handleCrashReports(send: boolean): Promise<boolean>;
  setTelemetryEnabled(enabled: boolean): Promise<boolean>;
  signInAnonymously(): Promise<string>;
  signUpWithEmail(
    email: string,
    password: string,
    displayName: string,
  ): Promise<string>;
  signInWithEmail(email: string, password: string): Promise<string>;
  signInWithGoogleIdToken(idToken: string): Promise<string>;
  sendPasswordReset(email: string): Promise<boolean>;
  getIdToken(forceRefresh: boolean): Promise<string | null>;
  getAppCheckToken(forceRefresh: boolean): Promise<string | null>;
  pickAgreementTime(at: number): Promise<number>;
  scheduleAgreementReminder(
    uid: string,
    id: string,
    rule: string,
    at: number,
  ): Promise<boolean>;
  cancelAgreementReminder(rule: string): Promise<boolean>;
  signOut(): Promise<boolean>;
  firestoreSetDoc(
    collectionPath: string,
    docId: string,
    dataJson: string,
  ): Promise<boolean>;
  firestoreGetDoc(
    collectionPath: string,
    docId: string,
  ): Promise<string | null>;
  firestoreDeleteDoc(collectionPath: string, docId: string): Promise<boolean>;
  fetchRemoteConfig(): Promise<string>;
  generateGeminiContent(
    modelName: string,
    systemInstruction: string,
    prompt: string,
  ): Promise<string>;
  logAnalyticsEvent(name: string, paramsJson: string): void;
  logScreenView(screenName: string): void;
  recordNonFatalError(stage: string, message: string, stack: string): void;
  setStartupStage(stage: string): void;
}

export default TurboModuleRegistry.get<Spec>('FirebaseBridgeModule');
