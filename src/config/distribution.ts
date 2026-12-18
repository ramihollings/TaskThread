import {STANDALONE_APK} from '@env';

// Build capability flag. CI also omits both native and JS project settings.
export const standalone = STANDALONE_APK === 'true';
export const syncComingSoon =
  'Coming soon · Account sync and shared reviews. This build saves work on this device.';
