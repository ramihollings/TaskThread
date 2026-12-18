declare const __E2E__: boolean;
declare const __E2E_SKIP_ONBOARDING__: boolean;
// Lane B: true only for sideload builds (PHONE_AGENT_BUILD=true). False in
// every prod Play build — the autonomous phone agent must never ship to Play.
declare const __PHONE_AGENT__: boolean;

declare module '@env' {
  // App Configuration
  export const APP_URL: string;

  // Feature Flags
  export const ENABLE_OFFLINE_MODE: string;

  export const STANDALONE_APK: string | undefined;
  // Optional BYO Firebase Backend
  export const FIREBASE_PROJECT_ID: string | undefined;
  export const FIREBASE_HOSTING_ORIGIN: string | undefined;
}
