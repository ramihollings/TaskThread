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
import {FadeIn, LinearTransition} from 'react-native-reanimated';

/** Spec-literal mount fade duration (ms). */
export const FADE_IN_DURATION_MS = 350;
/** Spec-literal layout-spring damping. */
export const SPRING_DAMPING = 18;
/** Spec-literal layout-spring stiffness. */
export const SPRING_STIFFNESS = 120;

/**
 * Entering animation for mounting views (e.g. the empty-state avatar):
 * a 350ms fade so content blooms in instead of popping.
 */
export const fadeInEntering = FadeIn.duration(FADE_IN_DURATION_MS);

/**
 * Layout animation for views that move/resize on state change (e.g. the
 * avatar repositioning when the empty state gives way to chat): a soft
 * spring, damping 18 / stiffness 120 per the spec.
 */
export const springLayout = LinearTransition.springify()
  .damping(SPRING_DAMPING)
  .stiffness(SPRING_STIFFNESS);

/**
 * Stack-navigator transition preset: smooth fade + scale instead of the
 * default Android fade-from-bottom cut. Spread into a stack navigator's
 * `screenOptions`.
 */
export const stackFadeScaleTransition = {
  cardStyleInterpolator: CardStyleInterpolators.forFadeFromCenter,
  transitionSpec: {
    open: TransitionSpecs.ScaleFromCenterAndroidSpec,
    close: TransitionSpecs.ScaleFromCenterAndroidSpec,
  },
} as const;
