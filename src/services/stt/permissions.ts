/**
 * Microphone permission, requested at use time (when the user taps the mic),
 * never at app start.
 *
 * Android: runtime `RECORD_AUDIO` permission via PermissionsAndroid, with a
 * plain-language rationale shown by the system prompt. A denial that the
 * user can still reverse (`denied`) is distinct from "don't ask again"
 * (`never-ask-again` / blocked): the UI tells the user to enable the mic in
 * system Settings for the latter instead of re-prompting into a dead end.
 *
 * iOS: no JS permission API is used — the system prompt appears when the
 * native recorder first starts, with the `NSMicrophoneUsageDescription`
 * string from Info.plist as the explanation. This function reports
 * `granted` so the caller proceeds to capture and lets iOS prompt.
 */
import {PermissionsAndroid, Platform} from 'react-native';

export type MicPermissionResult = 'granted' | 'denied' | 'never-ask-again';

export interface MicPermissionRationale {
  title: string;
  message: string;
  buttonPositive: string;
  buttonNegative: string;
}

export async function checkMicPermission(): Promise<MicPermissionResult> {
  if (Platform.OS !== 'android') {
    return 'granted';
  }
  const granted = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  );
  return granted ? 'granted' : 'denied';
}

export async function requestMicPermission(
  rationale: MicPermissionRationale,
): Promise<MicPermissionResult> {
  if (Platform.OS !== 'android') {
    return 'granted';
  }
  const permission = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
  if (await PermissionsAndroid.check(permission)) {
    return 'granted';
  }
  const result = await PermissionsAndroid.request(permission, rationale);
  if (result === PermissionsAndroid.RESULTS.GRANTED) {
    return 'granted';
  }
  if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
    return 'never-ask-again';
  }
  return 'denied';
}
