import React from 'react';
import {StyleSheet, useWindowDimensions, View} from 'react-native';
import Svg, {Ellipse, G, Circle} from 'react-native-svg';
import {
  ThreadAvatar,
  useThreadAvatarConfig,
} from '../../../components/ThreadAvatar';
import {useTheme} from '../../../hooks';
import {ThreadSky} from '../../ThreadHome/ThreadSky';

type Props = {
  scene: 'welcome' | 'personal' | 'models' | 'privacy';
  avatarTestID?: string;
  preview?: boolean;
};

/** One personal identity throughout the introduction, with restrained orbit lines. */
export const ThreadIllustration: React.FC<Props> = ({
  scene,
  avatarTestID,
  preview,
}) => {
  const theme = useTheme();
  const {config} = useThreadAvatarConfig();
  const {width, height} = useWindowDimensions();
  const stageWidth = Math.min(340, width - 48);
  const avatarSize = Math.min(
    stageWidth - 36,
    scene === 'welcome'
      ? preview || height < 700
        ? 100
        : 138
      : height < 700
        ? 140
        : 190,
  );
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.stage,
        scene === 'welcome' && styles.sky,
        {width: stageWidth, height: avatarSize + 28},
      ]}>
      {scene === 'welcome' ? (
        <ThreadSky mode={theme.dark ? 'dark' : 'light'} count={0} />
      ) : (
        <Svg
          width={stageWidth}
          height={avatarSize + 28}
          viewBox="0 0 340 240"
          style={StyleSheet.absoluteFill}>
          <G fill="none" stroke={theme.colors.champagne}>
            <Ellipse
              cx={170}
              cy={120}
              rx={156}
              ry={64}
              rotation={-24}
              origin="170,120"
              opacity={0.14}
              strokeWidth={0.7}
            />
            <Ellipse
              cx={170}
              cy={120}
              rx={146}
              ry={88}
              rotation={24}
              origin="170,120"
              opacity={0.07}
              strokeWidth={0.7}
            />
          </G>
          <Circle
            cx={25}
            cy={158}
            r={2}
            fill={theme.colors.champagne}
            opacity={0.45}
          />
          <Circle
            cx={311}
            cy={77}
            r={2}
            fill={theme.colors.champagne}
            opacity={0.45}
          />
        </Svg>
      )}
      <ThreadAvatar
        size={avatarSize}
        config={config}
        paused={scene !== 'welcome'}
        aiState={
          preview
            ? 'FOCUS'
            : scene === 'personal'
              ? 'LISTENING'
              : scene === 'models'
                ? 'THINKING'
                : 'IDLE'
        }
        testID={avatarTestID}
      />
    </View>
  );
};
const styles = StyleSheet.create({
  sky: {borderRadius: 30, overflow: 'hidden'},
  stage: {alignItems: 'center', justifyContent: 'center'},
});
