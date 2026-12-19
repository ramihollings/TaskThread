import React from 'react';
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
  getPatternDash,
  getTextureOverlaySpec,
  shadeThreadColor,
  type ThreadAiState,
  type ResolvedThreadAvatarConfig,
} from './threadKnot';

export function fiberColors(
  config: ResolvedThreadAvatarConfig,
  state: ThreadAiState,
) {
  switch (state) {
    case 'ERROR':
      return ['#FFB343', '#FF574B'];
    case 'LISTENING':
      return ['#46F6DB', '#80BFFF'];
    case 'SPEAKING':
      return ['#41E1FF', '#FF90CB'];
    case 'SUCCESS':
      return ['#55FFD5', '#FFD080'];
    case 'THINKING':
      return ['#6BDBFF', '#D28BFF'];
    case 'FOCUS':
      return ['#83FBFF', '#FFE0F1'];
    default:
      return [config.baseColor, config.accentColor];
  }
}

type ArtProps = {
  config: ResolvedThreadAvatarConfig;
  state: ThreadAiState;
  id: string;
};

export const Strand = React.memo(function Strand({
  config,
  state,
  id,
  index,
  d,
  small = false,
}: ArtProps & {index: number; d: string; small?: boolean}) {
  const [cool, warm] = fiberColors(config, state);
  const width = (small ? 6 : 4.6) * config.strandWidth;
  const color = 'url(#' + id + ')';
  const dash = getPatternDash(config.pattern);
  const tex = getTextureOverlaySpec(
    config.texture,
    config.textureIntensity,
    0.85,
  );
  return (
    <G
      fill="none"
      strokeLinecap="round"
      opacity={
        state === 'STANDBY'
          ? index === 2
            ? 0.8
            : 0.26
          : index === 0
            ? 0.84
            : 1
      }>
      <Defs>
        <LinearGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          x1={35}
          y1={100}
          x2={165}
          y2={100}>
          <Stop offset="0" stopColor={cool} />
          <Stop offset="0.23" stopColor={shadeThreadColor(cool, 1.08, 0.38)} />
          <Stop
            offset="0.5"
            stopColor={state === 'ERROR' ? '#FFE28D' : '#BEBDFF'}
          />
          <Stop offset="0.78" stopColor={shadeThreadColor(warm, 1.12, 0.34)} />
          <Stop offset="1" stopColor={warm} />
        </LinearGradient>
      </Defs>
      {!small && config.glow > 0 ? (
        <Path
          d={d}
          stroke={color}
          strokeOpacity={config.glow * 0.16}
          strokeWidth={width * 3.8}
        />
      ) : null}
      <Path
        d={d}
        stroke={color}
        strokeOpacity={0.16 + config.glow * 0.3}
        strokeWidth={width * 1.9}
      />
      <Path
        testID={'thread-depth-layer-' + index}
        d={d}
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dash}
      />
      <Path
        d={d}
        stroke="#FFFFFF"
        strokeOpacity={config.material === 'BRUSHED' ? 0.24 : 0.6}
        strokeWidth={width * 0.28}
        strokeDasharray={dash}
      />
      {!small && !dash && config.material === 'LUMINOUS' ? (
        <Path
          d={d}
          stroke="#FFFFFF"
          strokeWidth={width * 0.72}
          strokeOpacity={0.82}
          strokeDasharray={[1.6, 93 + index * 12]}
          strokeLinecap="round"
        />
      ) : null}
      {!small && config.textureIntensity > 0.05 ? (
        <Path
          d={d}
          stroke="#FFFFFF"
          strokeWidth={width * 0.52}
          strokeOpacity={tex.opacity}
          strokeDasharray={tex.dashArray}
        />
      ) : null}
    </G>
  );
});

export const Pearl = React.memo(function Pearl({config, state, id}: ArtProps) {
  const [cool, warm] = fiberColors(config, state);
  const radius = 53;
  return (
    <G>
      <Defs>
        <RadialGradient
          id={id + '-pearl'}
          cx="60%"
          cy="29%"
          r="74%"
          fx="60%"
          fy="29%">
          <Stop offset="0" stopColor="#FFFFF9" />
          <Stop offset="0.33" stopColor="#FCF9F8" />
          <Stop offset="0.62" stopColor="#DEE4F1" />
          <Stop
            offset="0.87"
            stopColor={shadeThreadColor(
              '#9FAFCF',
              1.23 - config.coreDepth * 0.32,
            )}
          />
          <Stop offset="1" stopColor="#D2E7FB" />
        </RadialGradient>
        <RadialGradient id={id + '-blush'} cx="50%" cy="50%" r="50%">
          <Stop
            offset="0"
            stopColor={warm}
            stopOpacity={state === 'SUCCESS' ? 0.57 : 0.34}
          />
          <Stop offset="1" stopColor={warm} stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id={id + '-rim'} x1="0%" x2="100%" y1="30%" y2="70%">
          <Stop offset="0" stopColor={cool} stopOpacity=".65" />
          <Stop offset="0.18" stopColor={cool} stopOpacity=".06" />
          <Stop offset="0.65" stopColor={warm} stopOpacity="0" />
          <Stop offset="1" stopColor={warm} stopOpacity=".56" />
        </LinearGradient>
      </Defs>
      <Circle
        cx={100}
        cy={100}
        r={radius}
        fill={'url(#' + id + '-pearl)'}
        stroke="#8AA3C9"
        strokeWidth={0.85}
      />
      <Circle cx={100} cy={100} r={radius} fill={'url(#' + id + '-rim)'} />
      <Path
        d="M58 122 C77 145 123 151 147 116 C130 157 77 162 58 122Z"
        fill={cool}
        opacity={0.18}
      />
      <Path
        d="M61 76 C68 57 93 48 111 54 Q83 54 61 76Z"
        fill="#FFFFFF"
        opacity={0.8}
      />
      <Ellipse
        cx={82}
        cy={62}
        rx={6}
        ry={2.6}
        transform="rotate(-22 82 62)"
        fill="#FFFFFF"
        opacity={0.88}
      />
      {config.eyeStyle === 'EXPRESSIVE_PAIR' && state !== 'STANDBY' && (
        <G fill={'url(#' + id + '-blush)'}>
          <Ellipse cx={69} cy={114} rx={13} ry={7} />
          <Ellipse cx={131} cy={114} rx={13} ry={7} />
        </G>
      )}
      <Path
        d="M59 69 C77 44 115 40 136 64"
        stroke="#FFFFFF"
        strokeOpacity={0.75}
        fill="none"
        strokeLinecap="round"
        strokeWidth={1.2}
      />
      <Path
        d="M54 121 Q75 162 119 147"
        stroke={cool}
        strokeOpacity={0.48}
        fill="none"
        strokeWidth={1.7}
      />
    </G>
  );
});

export function PearlEye({state, left}: {state: ThreadAiState; left: boolean}) {
  if (
    ['STANDBY', 'SUCCESS', 'LISTENING', 'THINKING', 'ERROR'].includes(state)
  ) {
    const line =
      state === 'STANDBY'
        ? 'M6 25 Q20 41 34 25'
        : state === 'THINKING' || state === 'ERROR'
          ? 'M10 16 L30 27 L10 38'
          : 'M5 32 Q20 9 35 32';
    return (
      <Path
        d={line}
        transform={left ? undefined : 'translate(40 0) scale(-1 1)'}
        stroke="#0A1933"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    );
  }
  return (
    <G>
      <Ellipse cx={20} cy={28} rx={15.5} ry={24} fill="#0A172D" />
      <Ellipse cx={19} cy={35} rx={11} ry={13} fill="#345377" />
      <Ellipse cx={20} cy={25} rx={12} ry={16} fill="#09162D" />
      <Circle cx={24} cy={16} r={5.2} fill="#FFFFFF" />
      <Path
        d="M11 36 Q16 46 26 42"
        fill="none"
        stroke="#82E8FF"
        strokeWidth={2.5}
        strokeLinecap="round"
        opacity={0.85}
      />
      <Circle cx={15} cy={22} r={2.1} fill="#D5F8FF" />
    </G>
  );
}

export const Sparks = React.memo(function Sparks({
  state,
  config,
}: {
  state: ThreadAiState;
  config: ResolvedThreadAvatarConfig;
}) {
  const [a, b] = fiberColors(config, state);
  const bloom = state === 'SUCCESS';
  if (state === 'STANDBY') return null;
  return (
    <G testID={'thread-sparks-' + state}>
      {state === 'ERROR' ? (
        <Path
          d="M36 84 L24 73 L37 70 L28 52 L52 61 M163 100 L184 109 L169 119 L178 139 L156 132 M82 40 L90 21 L101 34 L109 20 L119 43"
          stroke={a}
          strokeWidth={2.6}
          strokeLinejoin="round"
          fill="none"
        />
      ) : null}
      {[
        [22, 95],
        [49, 43],
        [153, 153],
        [170, 66],
        [153, 44],
        [36, 134],
        [94, 178],
        [172, 122],
        [78, 26],
        [128, 25],
        [28, 64],
        [62, 166],
      ]
        .slice(0, bloom ? 12 : 7)
        .map(([x, y], i) => (
          <G key={x + '-' + y} transform={'translate(' + x + ' ' + y + ')'}>
            <Circle
              r={i % 3 === 0 ? 4 : 2.6}
              fill={i % 2 ? a : b}
              opacity={0.18}
            />
            <Circle r={i % 3 === 0 ? 1.8 : 1.15} fill={i % 2 ? a : b} />
            {bloom && i % 2 === 0 ? (
              <Path
                d="M0 -6 Q0 0 5 0 Q0 0 0 6 Q0 0 -5 0 Q0 0 0 -6"
                fill="#FFF8CA"
              />
            ) : null}
          </G>
        ))}
    </G>
  );
});

// The tails fade into the app surface. Their two crossings join the same
// orbit on both sides, even when the Home portrait is moved to an edge.
export const FiberWings = React.memo(function FiberWings({
  id,
  config,
  state,
  attention,
  nodes,
}: ArtProps & {attention: boolean; nodes: number}) {
  const [cool, warm] = fiberColors(config, state);
  return (
    <G testID="thread-signal-wings" fill="none">
      <Defs>
        <LinearGradient id={id + '-tail'} x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0" stopColor={cool} stopOpacity={0} />
          <Stop offset="0.14" stopColor={cool} stopOpacity={0.46} />
          <Stop offset="0.32" stopColor={cool} />
          <Stop offset="0.58" stopColor="#AEAEFF" />
          <Stop offset="0.69" stopColor={warm} />
          <Stop offset="0.86" stopColor={warm} stopOpacity={0.64} />
          <Stop offset="1" stopColor={warm} stopOpacity={0} />
        </LinearGradient>
        <LinearGradient id={id + '-echo'} x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0" stopColor="#9879FB" stopOpacity={0} />
          <Stop offset="0.23" stopColor="#9879FB" />
          <Stop offset="0.7" stopColor="#7B9BFA" />
          <Stop offset="0.82" stopColor={cool} />
          <Stop offset="1" stopColor={cool} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {[
        'M0 90 C45 155 99 144 144 89 S217 43 260 98 S354 154 400 94',
        'M0 127 C45 83 94 95 140 120 S210 146 258 124 S351 80 400 125',
      ].map((d, i) => (
        <G key={d}>
          <Path
            d={d}
            stroke={'url(#' + id + (i ? '-tail' : '-echo') + ')'}
            strokeWidth={11}
            strokeOpacity={config.glow * 0.22}
          />
          <Path
            d={d}
            stroke={'url(#' + id + (i ? '-tail' : '-echo') + ')'}
            strokeWidth={3.3}
            strokeOpacity={0.89}
          />
        </G>
      ))}
      {[
        [110, 120],
        [292, 110],
        [86, 86],
        [315, 143],
        [60, 145],
        [345, 83],
      ]
        .slice(0, Math.min(6, nodes))
        .map(([x, y], i) => (
          <G key={x}>
            <Circle
              cx={x}
              cy={y}
              r={6}
              fill={i % 2 ? warm : cool}
              opacity={0.19}
            />
            <Circle cx={x} cy={y} r={2.5} fill={i % 2 ? warm : cool} />
          </G>
        ))}
      {attention ? (
        <G testID="thread-attention-node">
          <Circle cx={298} cy={72} r={10} fill="#FFAF4F" opacity={0.25} />
          <Circle
            cx={298}
            cy={72}
            r={5}
            fill="#FFAF4F"
            stroke="#FFF0CF"
            strokeWidth={1}
          />
        </G>
      ) : null}
    </G>
  );
});
