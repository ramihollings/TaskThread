import React from 'react';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

// Unique paint IDs keep multiple mounted copies independent on Android.
const tones = {
  home: ['#A8F7FF', '#4CAFFF', '#615BEE'],
  inbox: ['#AFFFEA', '#2CD8C1', '#1879B7'],
  library: ['#EBD0FF', '#B896FF', '#7257EA'],
  more: ['#FFC6D6', '#FF889B', '#BF57A6'],
  voice: ['#FFDBF1', '#FF87B8', '#A350B4'],
  link: ['#BBFFF2', '#4CD4D6', '#197BB4'],
  file: ['#FFF1B9', '#FFBF65', '#EA774E'],
  feed: ['#FFECA4', '#FFA466', '#E45750'],
  mail: ['#B9F3FF', '#56B6FF', '#5A5FE5'],
  connect: ['#EFCFFF', '#B480FF', '#694EE0'],
} as const;
export type Illustration = keyof typeof tones;

export const GlassIcon = React.memo(
  ({
    name,
    size = 28,
    dark = true,
  }: {
    name: Illustration;
    size?: number;
    dark?: boolean;
  }) => {
    const id = 'g' + React.useId().replace(/[^a-zA-Z0-9]/g, '');
    const [light, mid, deep] = tones[name];
    const fill = 'url(#' + id + ')';
    const edge = dark ? '#ECFAFF' : '#FFFFFF';
    const stroke = dark ? light : deep;
    const body = () => {
      switch (name) {
        case 'home':
          return (
            <>
              <Path
                d="M6 15 18 5l12 10v13q0 3-4 3H10q-4 0-4-3Z"
                fill={fill}
                stroke={stroke}
                strokeWidth="1.2"
              />
              <Path
                d="m3.5 17 12-11q2.5-2.2 5 0l12 11"
                stroke={edge}
                strokeWidth="3.4"
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d="M14 31v-7a4 4 0 0 1 8 0v7"
                fill="#263C93"
                opacity=".76"
              />
              <Circle cx="18" cy="15" r="2.1" fill={edge} />
            </>
          );
        case 'file':
        case 'inbox':
          return (
            <>
              <Path d="M3 12q0-4 4-4h7l4 4h11q4 0 4 4v11H3Z" fill={deep} />
              <Rect
                x="8"
                y="6"
                width="20"
                height="19"
                rx="3.5"
                fill={edge}
                stroke={stroke}
                strokeWidth="1.2"
                transform="rotate(-7 18 16)"
              />
              <Path
                d="m12 12 11-1M12.5 16l7-.7"
                stroke={mid}
                strokeWidth="2"
                strokeLinecap="round"
              />
              <Path
                d={
                  name === 'inbox'
                    ? 'M3 19h9q1 5 6 5t6-5h9v8q0 4-5 4H8q-5 0-5-4Z'
                    : 'M3 17h30v10q0 4-5 4H8q-5 0-5-4Z'
                }
                fill={fill}
                stroke={stroke}
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
            </>
          );
        case 'library':
          return (
            <>
              <Rect
                x="4"
                y="8"
                width="7.5"
                height="23"
                rx="2.3"
                fill={deep}
                stroke={stroke}
              />
              <Rect
                x="12"
                y="4"
                width="8.5"
                height="27"
                rx="2.5"
                fill={fill}
                stroke={stroke}
              />
              <G transform="rotate(-14 27 21)">
                <Rect
                  x="23"
                  y="9"
                  width="8"
                  height="22"
                  rx="2"
                  fill={fill}
                  stroke={stroke}
                />
                <Path d="M25 14h4m-4 12h4" stroke={edge} strokeWidth="2" />
              </G>
              <Path
                d="M6 14h3.5M14 9h4.5M14 25h4.5"
                stroke={edge}
                strokeWidth="1.8"
              />
            </>
          );
        case 'more':
          return (
            <>
              <Rect
                x="4"
                y="5"
                width="12"
                height="12"
                rx="4"
                fill={fill}
                stroke={stroke}
              />
              <Circle cx="26" cy="11" r="6" fill={mid} stroke={stroke} />
              <Rect
                x="20"
                y="20"
                width="12"
                height="12"
                rx="4"
                fill={fill}
                stroke={stroke}
              />
              <Path
                d="M10 18.5q1 6.5 7.5 7.5Q11 27 10 33.5 9 27 2.5 26 9 25 10 18.5"
                fill={dark ? light : deep}
              />
            </>
          );
        case 'voice':
          return (
            <>
              <Rect
                x="12"
                y="3"
                width="12"
                height="21"
                rx="6"
                fill={fill}
                stroke={stroke}
              />
              <Path
                d="M7 17a11 11 0 0 0 22 0M18 28v4m-5 0h10"
                fill="none"
                stroke={stroke}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <Path
                d="M16 13v3m4-6v9"
                stroke={edge}
                strokeWidth="2"
                strokeLinecap="round"
              />
            </>
          );
        case 'feed':
          return (
            <>
              <Rect
                x="3"
                y="3"
                width="30"
                height="30"
                rx="10"
                fill={fill}
                stroke={stroke}
              />
              <Path
                d="M10 10a16 16 0 0 1 16 16M10 17a9 9 0 0 1 9 9"
                fill="none"
                stroke={edge}
                strokeWidth="3.1"
                strokeLinecap="round"
              />
              <Circle cx="11" cy="25" r="2.7" fill={edge} />
            </>
          );
        case 'mail':
          return (
            <>
              <Rect
                x="3"
                y="7"
                width="30"
                height="23"
                rx="5"
                fill={fill}
                stroke={stroke}
              />
              <Path
                d="m5 10 11 9q2 2 4 0l11-9"
                strokeWidth="2.5"
                stroke={edge}
                fill="none"
              />
              <Path d="m6 28 8-7m8 0 8 7" stroke={light} strokeWidth="1.7" />
            </>
          );
        case 'link':
          return (
            <G
              transform="rotate(43 18 18)"
              strokeWidth="4"
              fill="none"
              strokeLinecap="round">
              <Rect x="11" y="2" width="14" height="17" rx="7" stroke={fill} />
              <Rect x="11" y="17" width="14" height="17" rx="7" stroke={fill} />
              <Path d="M18 13v10" stroke={stroke} />
            </G>
          );
        case 'connect':
          return (
            <>
              <Path
                d="m8 24 9-16 11 16Z"
                stroke={stroke}
                strokeWidth="2.5"
                fill="none"
              />
              {[
                [8, 25],
                [18, 8],
                [28, 25],
              ].map(([x, y]) => (
                <Circle
                  key={x}
                  cx={x}
                  cy={y}
                  r="5.6"
                  fill={fill}
                  stroke={stroke}
                />
              ))}
            </>
          );
      }
    };
    return (
      <Svg width={size} height={size} viewBox="0 0 36 36" accessible={false}>
        <Defs>
          <LinearGradient id={id} x1="12%" y1="0%" x2="76%" y2="100%">
            <Stop offset="0" stopColor={light} />
            <Stop offset=".43" stopColor={mid} />
            <Stop offset="1" stopColor={deep} />
          </LinearGradient>
        </Defs>
        {body()}
      </Svg>
    );
  },
);

export const AddOrb = React.memo(({size = 68}: {size?: number}) => {
  const id = 'orb' + React.useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72" accessible={false}>
      <Defs>
        <RadialGradient id={id} cx="33%" cy="15%" r="91%">
          <Stop offset="0" stopColor="#94F5FF" />
          <Stop offset=".44" stopColor="#438FFF" />
          <Stop offset=".75" stopColor="#6557EE" />
          <Stop offset="1" stopColor="#AC87FD" />
        </RadialGradient>
        <LinearGradient id={id + 'r'} x1="0%" y1="17%" x2="100%" y2="78%">
          <Stop offset="0" stopColor="#65FCF5" />
          <Stop offset=".49" stopColor="#B1BDFF" />
          <Stop offset="1" stopColor="#FF9DAD" />
        </LinearGradient>
      </Defs>
      <Circle
        cx="36"
        cy="36"
        r="31"
        fill={'url(#' + id + ')'}
        stroke={'url(#' + id + 'r)'}
        strokeWidth="1.7"
      />
      <Ellipse
        cx="36"
        cy="36"
        rx="35"
        ry="24"
        fill="none"
        stroke={'url(#' + id + 'r)'}
        strokeWidth="1.6"
        transform="rotate(-37 36 36)"
      />
      <Path
        d="M13 25Q27 1 51 14"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity=".58"
        strokeLinecap="round"
        strokeWidth="1.6"
      />
      <Path
        d="M36 23.5v25M23.5 36h25"
        stroke="#FFFFFF"
        strokeWidth="5.4"
        strokeLinecap="round"
      />
    </Svg>
  );
});

// Draw light inside the lens so the glass stays legible over any screen.
// No screen snapshots, blur buffers, or continuous animation.
export const GlassLens = React.memo(({dark}: {dark: boolean}) => {
  const id = 'lens' + React.useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 356 70"
      preserveAspectRatio="none"
      accessible={false}>
      <Defs>
        <LinearGradient id={id} x1="5%" y1="0%" x2="65%" y2="100%">
          <Stop
            offset="0"
            stopColor={dark ? '#3D5063' : '#F5FDFF'}
            stopOpacity=".9"
          />
          <Stop
            offset=".45"
            stopColor={dark ? '#1F273B' : '#E8EFFF'}
            stopOpacity=".84"
          />
          <Stop
            offset="1"
            stopColor={dark ? '#1E1C30' : '#F8F5FF'}
            stopOpacity=".87"
          />
        </LinearGradient>
        <RadialGradient id={id + 'b'} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#7D87FF" stopOpacity=".59" />
          <Stop offset="1" stopColor="#6660F7" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="356" height="70" fill={'url(#' + id + ')'} />
      <Ellipse cx="178" cy="25" rx="92" ry="64" fill={'url(#' + id + 'b)'} />
      <Path
        d="M0 0H356V12Q260 -10 160 18T0 25Z"
        fill="#FFFFFF"
        opacity={dark ? 0.045 : 0.38}
      />
      <Path
        d="M26 1H328"
        stroke="#FFFFFF"
        strokeWidth="1"
        opacity={dark ? 0.38 : 0.92}
      />
    </Svg>
  );
});
