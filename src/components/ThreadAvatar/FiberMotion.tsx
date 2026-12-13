import React from 'react';
import {
  SensorType,
  useAnimatedReaction,
  useAnimatedSensor,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

export function normalizedAxis(value: number) {
  'worklet';
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}

export function GravitySway({tilt}: {tilt: SharedValue<number>}) {
  // Gravity filters linear acceleration. Sampling only on the visible portrait
  // keeps the sensor off in lists, standby and during reduced motion.
  const {sensor} = useAnimatedSensor(SensorType.GRAVITY, {
    interval: 80,
    adjustToInterfaceOrientation: true,
  });
  useAnimatedReaction(
    () => sensor.value.x,
    x => {
      tilt.value = withSpring(normalizedAxis(x / 6), {
        stiffness: 85,
        damping: 17,
      });
    },
  );
  React.useEffect(
    () => () => {
      tilt.value = 0;
    },
    [tilt],
  );
  return null;
}
