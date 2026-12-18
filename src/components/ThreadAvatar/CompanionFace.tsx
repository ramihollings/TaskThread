import * as React from 'react';
import {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import {
  shadeThreadColor,
  type ResolvedThreadAvatarConfig,
  type ThreadAiState,
} from './threadKnot';

export function signalColor(state: ThreadAiState, accent: string) {
  switch (state) {
    case 'LISTENING':
      return '#63FFCE';
    case 'THINKING':
      return '#C3AAFF';
    case 'SPEAKING':
      return '#67ECFF';
    case 'ERROR':
      return '#FFBD76';
    default:
      return shadeThreadColor(accent, 1.35, 0.22);
  }
}

// Both the single-SVG chat icon and the animated portrait use this 200-unit stage.
export const CompanionShell = React.memo(function CompanionShell({
  id,
  config,
  signal,
}: {
  id: string;
  config: ResolvedThreadAvatarConfig;
  signal: string;
}) {
  const {baseColor, accentColor, coreDepth, glow} = config;
  return (
    <G>
      <Defs>
        <LinearGradient id={id + '-shell'} x1="24%" y1="0%" x2="68%" y2="100%">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop
            offset="0.18"
            stopColor={shadeThreadColor(accentColor, 1.25, 0.62)}
          />
          <Stop offset="0.46" stopColor={accentColor} />
          <Stop offset="0.77" stopColor={shadeThreadColor(baseColor, 0.52)} />
          <Stop offset="0.9" stopColor={baseColor} />
          <Stop offset="1" stopColor={signal} />
        </LinearGradient>
        <RadialGradient id={id + '-glass'} cx="50%" cy="42%" r="60%">
          <Stop offset="0" stopColor="#040B22" />
          <Stop
            offset="0.67"
            stopColor={shadeThreadColor(baseColor, 0.37 - coreDepth * 0.21)}
          />
          <Stop offset="0.89" stopColor={shadeThreadColor(baseColor, 0.48)} />
          <Stop offset="1" stopColor={accentColor} />
        </RadialGradient>
        <LinearGradient
          id={id + '-reflection'}
          x1="0%"
          y1="0%"
          x2="12%"
          y2="100%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity=".42" />
          <Stop offset="1" stopColor={accentColor} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Circle
        cx={100}
        cy={100}
        r={61}
        fill={shadeThreadColor(baseColor, 0.33)}
      />
      <Circle
        cx={100}
        cy={100}
        r={59.5}
        fill={`url(#${id}-shell)`}
        stroke={signal}
        strokeWidth={1.1}
      />
      <Path
        d="M52 77 C66 45 104 35 132 57"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity=".83"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <Path
        d="M64 141 Q100 169 136 141"
        fill="none"
        stroke={signal}
        strokeOpacity={0.42 + 0.5 * glow}
        strokeWidth={1.7}
        strokeLinecap="round"
      />
      <Path
        d="M100 55 C136 55 154 75 154 102 C154 132 131 145 100 145 C69 145 46 132 46 102 C46 75 64 55 100 55Z"
        fill={`url(#${id}-glass)`}
        stroke="#07122C"
        strokeWidth={2.4}
      />
      <Path
        d="M52 94 C57 52 130 42 147 88 Q114 65 52 106Z"
        fill={`url(#${id}-reflection)`}
      />
      <Path
        d="M61 78 Q69 67 84 64"
        fill="none"
        stroke="#F4FAFF"
        strokeOpacity=".78"
        strokeWidth={2.3}
        strokeLinecap="round"
      />
      <Path
        d="M69 134 Q96 151 130 134"
        fill="none"
        stroke={signal}
        strokeWidth={1.5}
        strokeOpacity={0.25 + 0.6 * glow}
      />
      <Path
        d="M42 92 L42 105 M158 92 L158 105"
        fill="none"
        stroke={signal}
        strokeWidth={3}
        strokeLinecap="round"
      />
    </G>
  );
});

export function CompanionEye({id, signal}: {id: string; signal: string}) {
  return (
    <G>
      <Defs>
        <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0" stopColor="#F5FFFF" />
          <Stop offset="0.45" stopColor="#92F6FF" />
          <Stop offset="1" stopColor={signal} />
        </LinearGradient>
      </Defs>
      <Ellipse
        cx={20}
        cy={27}
        rx={20}
        ry={27}
        fill={signal}
        fillOpacity={0.2}
      />
      <Ellipse cx={20} cy={27} rx={16.4} ry={24} fill={`url(#${id})`} />
      <Ellipse cx={20} cy={25} rx={10.5} ry={16.4} fill="#071735" />
      <Circle cx={14.5} cy={15} r={5.3} fill="#FFFFFF" />
      <Circle cx={25.3} cy={33} r={2.35} fill="#AFEEFF" />
    </G>
  );
}

// Local origin at the center of the mouth so the speech envelope opens it in place.
export function Expression({
  state,
  signal,
  pearl = false,
}: {
  pearl?: boolean;
  state: ThreadAiState;
  signal: string;
}) {
  return (
    <G testID={`thread-expression-${state}`}>
      {pearl &&
      !['SPEAKING', 'ERROR', 'SUCCESS'].includes(state) ? null : state ===
        'THINKING' ? (
        [-9, 0, 9].map(x => (
          <Circle key={x} cx={x} cy={0} r={2.55} fill={signal} />
        ))
      ) : state === 'SPEAKING' ? (
        <Ellipse cx={0} cy={0} rx={7.5} ry={5.8} fill={signal} />
      ) : (
        <Path
          d={
            state === 'ERROR'
              ? 'M-7 3 Q0 -4 7 3'
              : state === 'LISTENING'
                ? 'M-6 0 Q0 3 6 0'
                : 'M-9 -3 Q0 7 9 -3'
          }
          fill="none"
          stroke={pearl || state === 'ERROR' ? signal : '#D2FCFF'}
          strokeWidth={3.8}
          strokeLinecap="round"
        />
      )}
    </G>
  );
}

export function eyeLayout(config: ResolvedThreadAvatarConfig) {
  const gap = config.eyeSpacing * 22;
  const width = Math.min(25 * config.eyeSize, (gap * 2 - 2) / 1.22);
  const height = width * 1.35;
  return {gap, width, height, top: 96 - height / 2};
}
