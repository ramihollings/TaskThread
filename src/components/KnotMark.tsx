import React from 'react';
import Svg, {Path} from 'react-native-svg';
import {threadGlass} from '../theme/threadGlass';
import type {SuprThemeMode} from '../theme/suprTokens';

// Open ends let the two loops pass over and under one another at small sizes.
export function KnotMark({
  mode,
  size = 22,
}: {
  mode: SuprThemeMode;
  size?: number;
}) {
  const [mint, , lilac] = threadGlass[mode].fibers;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      strokeLinecap="round"
      strokeWidth={2.5}
      accessible={false}
      pointerEvents="none">
      <Path
        d="M11.7 16.7C3.5 25.8 -2.9 11.4 6.5 9.2C11.8 8 15.4 19.8 21.5 18.8"
        stroke={lilac}
      />
      <Path
        d="M16.3 11.3C24.5 2.2 30.9 16.6 21.5 18.8C16.2 20 12.6 8.2 6.5 9.2"
        stroke={mint}
      />
    </Svg>
  );
}
