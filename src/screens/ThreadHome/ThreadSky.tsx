import React from 'react';
import {StyleSheet, View} from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import {threadGlass} from '../../theme/threadGlass';
import type {SuprThemeMode} from '../../theme/suprTokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// One pass along the actual strand. No animation is mounted while idle.
function KnotPulse({d, color}: {d: string; color: string}) {
  const offset = useSharedValue(24);
  React.useEffect(() => {
    offset.value = withTiming(-160, {duration: 860});
    return () => cancelAnimation(offset);
  }, [offset]);
  const props = useAnimatedProps<{strokeDashoffset: number}>(() => ({
    strokeDashoffset: offset.value,
  }));
  return (
    <AnimatedPath
      testID="knot-pulse"
      animatedProps={props}
      d={d}
      stroke={color}
      strokeWidth={3.2}
      strokeDasharray={[22, 220]}
      strokeLinecap="round"
      fill="none"
    />
  );
}

export function ThreadSky({
  mode,
  count,
  pulse,
  lit,
}: {
  mode: SuprThemeMode;
  count: number;
  pulse?: string;
  lit?: boolean[];
}) {
  const reduced = useReducedMotion();
  const {sky, fibers} = threadGlass[mode];
  const daylight = mode === 'light';
  const id = 'sky' + React.useId().replace(/[^a-z0-9]/gi, '');
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 360 200"
        preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id + 'night'} x1="0%" y1="0%" x2="100%" y2="90%">
            <Stop offset="0" stopColor={sky[0]} />
            <Stop offset=".48" stopColor={sky[1]} />
            <Stop offset="1" stopColor={sky[2]} />
          </LinearGradient>
          <RadialGradient id={id + 'halo'} cx="50%" cy="50%" rx="46%" ry="60%">
            <Stop
              offset="0"
              stopColor={daylight ? '#FFFFFF' : '#8099FF'}
              stopOpacity={daylight ? '1' : '.44'}
            />
            <Stop offset="1" stopColor="#454488" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id={id + 'silk'} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0" stopColor={fibers[0]} />
            <Stop offset=".55" stopColor={fibers[2]} />
            <Stop offset="1" stopColor={fibers[1]} />
          </LinearGradient>
        </Defs>
        <Rect width={360} height={200} fill={'url(#' + id + 'night)'} />
        <Rect width={360} height={200} fill={'url(#' + id + 'halo)'} />
        {Array.from({length: 37}, (_, i) => (
          <Circle
            key={i}
            cx={(i * 103 + 13) % 359}
            cy={(i * i * 17 + i * 7 + 21) % 197}
            r={i % 7 === 0 ? 1.25 : 0.7}
            fill={daylight ? '#5269B2' : '#CEDDFF'}
            opacity={i % 3 === 0 ? 0.6 : 0.26}
          />
        ))}
        {[
          'M-12 88 C56 180 99 24 180 99 S295 138 372 90',
          'M-8 118 C64 38 102 164 182 100 S294 72 370 112',
        ].map(d => (
          <React.Fragment key={d}>
            <Path
              d={d}
              stroke={'url(#' + id + 'silk)'}
              fill="none"
              strokeWidth={7}
              opacity={0.055}
            />
            <Path
              d={d}
              stroke={'url(#' + id + 'silk)'}
              fill="none"
              strokeWidth={1.1}
              opacity={0.57}
            />
          </React.Fragment>
        ))}
        {fibers.slice(0, count).map((color, i) => {
          const x = i % 2 ? 294 : 66,
            y = i === 0 || i === 3 ? 35 : 165;
          const d = `M180 100 C${i % 2 ? 246 : 114} 100 ${i % 2 ? 237 : 123} ${y} ${x} ${y}`;
          return (
            <React.Fragment key={color}>
              <Path
                d={d}
                stroke={color}
                strokeWidth={lit?.[i] ? 2 : 1.15}
                opacity={lit?.[i] ? 1 : 0.76}
                fill="none"
              />
              {pulse && !reduced && lit?.[i] && (
                <KnotPulse key={pulse} d={d} color={color} />
              )}
              <Circle cx={x} cy={y} r={11} fill={color} opacity={0.09} />
              <Circle cx={x} cy={y} r={5} fill={color} opacity={0.22} />
              <Circle cx={x} cy={y} r={2.5} fill={color} />
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}
