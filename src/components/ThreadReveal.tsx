import React, {useMemo} from 'react';
import type {StyleProp, ViewStyle} from 'react-native';
import Animated, {
  FadeInDown,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import {SUPR_BASE_MS, SUPR_EASE_OUT} from '../theme/transitions';

export const threadLayout =
  LinearTransition.duration(SUPR_BASE_MS).easing(SUPR_EASE_OUT);

/** Key by the active section so typing and data refreshes keep their position. */
export function ThreadReveal({
  children,
  style,
  index = 0,
}: React.PropsWithChildren<{style?: StyleProp<ViewStyle>; index?: number}>) {
  const reduced = useReducedMotion();
  const entering = useMemo(
    () =>
      reduced
        ? undefined
        : FadeInDown.duration(SUPR_BASE_MS)
            .easing(SUPR_EASE_OUT)
            .withInitialValues({transform: [{translateY: 6}]})
            .delay(Math.min(index * 20, 60)),
    [index, reduced],
  );
  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}
