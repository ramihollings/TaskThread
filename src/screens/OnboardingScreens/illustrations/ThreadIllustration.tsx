import React, {useMemo} from 'react';
import {StyleSheet, useWindowDimensions, View} from 'react-native';
import Svg, {Circle, Ellipse, G, Path, Rect} from 'react-native-svg';

import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  ThreadAvatar,
} from '../../../components/ThreadAvatar';
import {useTheme} from '../../../hooks';

type ThreadIllustrationProps = {
  scene: 'welcome' | 'personal' | 'models' | 'privacy';
  avatarTestID?: string;
};

/** Decorative, text-free scenes share a single static filament knot. */
export const ThreadIllustration: React.FC<ThreadIllustrationProps> = ({
  scene,
  avatarTestID,
}) => {
  const theme = useTheme();
  const {width, height} = useWindowDimensions();
  const accent = theme.dark ? theme.colors.champagne : theme.colors.primary;
  const config = useMemo(
    () => ({...DEFAULT_THREAD_AVATAR_CONFIG, density: 20, baseColor: accent}),
    [accent],
  );
  const isWelcome = scene === 'welcome';
  const canvasWidth = isWelcome ? Math.min(320, width - 48) : 320;
  const scale = isWelcome
    ? 1
    : Math.min(1, (width - 48) / 320, height < 700 ? 0.86 : 1);
  const avatarSize = isWelcome
    ? height < 700
      ? 176
      : 184
    : scene === 'models'
      ? 144
      : scene === 'privacy'
        ? 100
        : 112;
  const avatarX = (canvasWidth - avatarSize) / 2;
  const avatarY = isWelcome
    ? 12
    : scene === 'models'
      ? 34
      : scene === 'privacy'
        ? 28
        : 48;

  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{width: canvasWidth * scale, height: 220 * scale}}>
      <View style={[styles.canvas, {width: canvasWidth, transform: [{scale}]}]}>
        <Svg width={canvasWidth} height={220} viewBox="0 0 320 220">
          <G fill="none" stroke={accent} strokeLinecap="round">
            <Ellipse
              cx={160}
              cy={112}
              rx={144}
              ry={64}
              rotation={-18}
              origin="160, 112"
              strokeWidth={0.6}
              opacity={0.2}
            />
            <Ellipse
              cx={160}
              cy={112}
              rx={132}
              ry={76}
              rotation={22}
              origin="160, 112"
              strokeWidth={0.6}
              opacity={0.12}
            />
            {scene === 'personal' || scene === 'privacy' ? (
              <>
                <Rect
                  x={104}
                  y={8}
                  width={112}
                  height={196}
                  rx={25}
                  fill={theme.colors.background}
                  strokeWidth={1.4}
                  opacity={0.8}
                />
                <Path d="M146 20h28M148 192h24" strokeWidth={2} opacity={0.5} />
              </>
            ) : null}
            {scene === 'models' ? (
              <>
                <Rect
                  x={24}
                  y={50}
                  width={76}
                  height={126}
                  rx={17}
                  fill={theme.colors.background}
                  strokeWidth={1.4}
                  opacity={0.8}
                />
                <Path d="M52 61h20M54 165h16" strokeWidth={1.4} opacity={0.6} />
                <Path
                  d="M231 135h46a19 19 0 0 0 2-38 29 29 0 0 0-54-5 22 22 0 0 0 6 43Z"
                  fill={theme.colors.background}
                  strokeWidth={1.4}
                  opacity={0.8}
                />
                <Path
                  d="M100 114h20m80 0h18"
                  strokeDasharray="2 5"
                  strokeWidth={1.2}
                  opacity={0.7}
                />
                <Circle cx={62} cy={112} r={10} strokeWidth={1} opacity={0.6} />
                <Path
                  d="M57 112h10m-5-5v10M246 110h20m-15 7h10"
                  strokeWidth={1.2}
                  opacity={0.65}
                />
              </>
            ) : null}
            {scene === 'privacy' ? (
              <>
                <Path
                  d="M160 128c-10 7-20 10-29 11v19c0 18 12 30 29 37 17-7 29-19 29-37v-19c-9-1-19-4-29-11Z"
                  fill={theme.colors.background}
                  strokeWidth={1.3}
                />
                <Rect
                  x={151}
                  y={157}
                  width={18}
                  height={15}
                  rx={3}
                  strokeWidth={1.3}
                />
                <Path
                  d="M155 157v-5a5 5 0 0 1 10 0v5m-5 6v3"
                  strokeWidth={1.3}
                />
              </>
            ) : null}
          </G>
          <Circle cx={35} cy={143} r={2} fill={accent} opacity={0.5} />
          <Circle cx={285} cy={80} r={2} fill={accent} opacity={0.5} />
          <Circle cx={252} cy={184} r={1.2} fill={accent} opacity={0.4} />
        </Svg>
        <View style={[styles.avatar, {left: avatarX, top: avatarY}]}>
          <ThreadAvatar
            size={avatarSize}
            config={config}
            paused
            testID={avatarTestID}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  canvas: {width: 320, height: 220, transformOrigin: 'top left'},
  avatar: {position: 'absolute'},
});
