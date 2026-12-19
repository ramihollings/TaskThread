import React from 'react';
import {ScrollView, useWindowDimensions, View} from 'react-native';
import Animated from 'react-native-reanimated';
import {SafeAreaView} from 'react-native-safe-area-context';

import {useTheme} from '../../../../hooks';
import {fadeInEntering} from '../../../../theme/transitions';
import {createStyles} from './styles';

export type OnboardingScaffoldProps = {
  /** 1-based screen index used for the testID. */
  step: 1 | 2 | 3 | 4 | 5 | 6;
  /** Optional body-level leading action. */
  topLeft?: React.ReactNode;
  /**
   * Hero visual block rendered between the header band and the
   * `content` block. Centered in the body's vertical free space.
   */
  illustration?: React.ReactNode;
  /**
   * `content` slot — eyebrow + title + body + any additional
   * children (chip grid, model radios, etc). Centered as a single
   * block under the illustration.
   */
  content: React.ReactNode;
  /** Bottom bar (Back + primary). Null on screen 5. */
  bottomBar?: React.ReactNode;
  /**
   * Center short introductions; top-anchor topic and model selection.
   * Both layouts scroll when content or accessibility text needs space.
   */
  layout?: 'centered' | 'top';
};

export const OnboardingScaffold: React.FC<OnboardingScaffoldProps> = ({
  step,
  topLeft,
  illustration,
  content,
  bottomBar,
  layout = 'centered',
}) => {
  const theme = useTheme();
  const {height} = useWindowDimensions();
  const styles = createStyles(theme, height < 700);
  return (
    <SafeAreaView
      testID={`onboarding-screen-${step}`}
      style={styles.root}
      edges={['top', 'bottom']}>
      <View style={step === 1 ? styles.welcome : styles.main}>
        <ScrollView
          testID={`onboarding-scroll-${step}`}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Animated.View
            entering={fadeInEntering}
            style={[
              styles.body,
              layout === 'centered' ? styles.bodyCentered : styles.bodyTop,
            ]}>
            {topLeft ? <View style={styles.topLeftSlot}>{topLeft}</View> : null}
            {illustration ? (
              <View style={styles.illustration}>{illustration}</View>
            ) : null}
            <View style={styles.content}>{content}</View>
          </Animated.View>
        </ScrollView>
      </View>
      {bottomBar ? <View style={styles.bottom}>{bottomBar}</View> : null}
    </SafeAreaView>
  );
};
