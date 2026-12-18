import {standalone} from '../../config/distribution';
import {privacyStore} from '../../store/PrivacyStore';

export type PrivacyVisibilityState = {
  hydrated: boolean;
  localOnly: boolean;
};

/**
 * Firebase workspace surfaces only. BYOK is independent. Returns true only when privacy preferences have hydrated and Stay on this
 * device (`localOnly`) is disabled.
 *
 * Reading `hydrated` and `localOnly` directly on the MobX `privacyStore` inside
 * `observer` components ensures workspace screens and navigation chrome react
 * immediately when the user toggles Stay on this device in Settings.
 */
export function isCloudUiVisible(
  store: PrivacyVisibilityState = privacyStore,
): boolean {
  return !standalone && store.hydrated && !store.localOnly;
}
