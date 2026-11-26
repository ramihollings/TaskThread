/**
 * Shared motion & navigation-transition presets (UI-polish spec Part 2 §3).
 *
 * One place defines the app's mount/transition physics so every screen —
 * including screens the next workstream generates — inherits the same
 * smooth fade/scale language instead of the default Android cut:
 *
 *   - Reanimated layout animations: `FadeIn.duration(350)` for mounting
 *     and `Layout.springify().damping(18).stiffness(120)` for layout
 *     changes (both values are spec-literal, exported as constants so
 *     tests can pin them).
 *   - React Navigation stack transitions: a fade + scale card
 *     interpolation driven by the Android-Q scale-from-center spring
 *     spec — not the default `FadeFromBottomAndroid` (fade + slide up).
 *
 * The Drawer navigator in App.tsx takes no card interpolator (drawer
 * screens slide with the drawer itself), so this preset applies to the
 * stack navigators only (Onboarding, DevTools). Navigation graphs,
 * stores and business logic are untouched.
 */
import {CardStyleInterpolators, TransitionSpecs} from '@react-navigation/stack';
import {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
} from 'react-native-reanimated';
import {SUPR_MOTION} from './suprTokens';

/** Spec-literal mount fade duration (ms). */
export const FADE_IN_DURATION_MS = 350;
/** Spec-literal layout-spring damping. */
export const SPRING_DAMPING = 18;
/** Spec-literal layout-spring stiffness. */
export const SPRING_STIFFNESS = 120;

/** Supr UI motion durations & springs (`SuprUi_DESIGN.md` §Motion). */
export const SUPR_FAST_MS = SUPR_MOTION.durationFast; // 120ms
export const SUPR_BASE_MS = SUPR_MOTION.durationBase; // 200ms
export const SUPR_SLOW_MS = SUPR_MOTION.durationSlow; // 320ms

export const SUPR_EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

export const SUPR_SPRING_GENTLE = SUPR_MOTION.springGentle;
export const SUPR_SPRING_SNAPPY = SUPR_MOTION.springSnappy;

/**
 * Entering animation for mounting views: a 350ms fade so content blooms in.
 */
export const fadeInEntering = FadeIn.duration(FADE_IN_DURATION_MS);

/**
 * Supr UI light-bloom page transition (`base` 200ms–`slow` 320ms, cubic-bezier(0.22,1,0.36,1)).
 */
export const suprPageLightEntering = FadeIn.duration(SUPR_BASE_MS).easing(
  SUPR_EASE_OUT,
);

export const suprPageLightExiting = FadeOut.duration(SUPR_FAST_MS);

/**
 * Staggered card / section entrance driven by Supr UI gentle spring (`260 / 26`).
 */
export function suprSectionEntering(index = 0) {
  return FadeInDown.delay(Math.min(index * 45, 220))
    .duration(SUPR_SLOW_MS)
    .springify()
    .stiffness(SUPR_SPRING_GENTLE.stiffness)
    .damping(SUPR_SPRING_GENTLE.damping);
}

/**
 * Layout animation for views that move/resize on state change.
 */
export const springLayout = LinearTransition.springify()
  .damping(SPRING_DAMPING)
  .stiffness(SPRING_STIFFNESS);

/**
 * Supr UI gentle layout spring (`stiffness: 260, damping: 26`).
 */
export const suprGentleLayout = LinearTransition.springify()
  .stiffness(SUPR_SPRING_GENTLE.stiffness)
  .damping(SUPR_SPRING_GENTLE.damping);

/**
 * Stack-navigator transition preset: smooth fade + scale instead of the
 * default Android fade-from-bottom cut.
 */
export const stackFadeScaleTransition = {
  cardStyleInterpolator: CardStyleInterpolators.forFadeFromCenter,
  transitionSpec: {
    open: TransitionSpecs.ScaleFromCenterAndroidSpec,
    close: TransitionSpecs.ScaleFromCenterAndroidSpec,
  },
} as const;

