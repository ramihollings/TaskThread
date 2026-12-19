import React from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import type {StyleProp, ViewStyle} from 'react-native';
import Animated, {useReducedMotion} from 'react-native-reanimated';

import {useTheme} from '../../hooks';
import {useSuprTheme} from '../SuprSurface';
import {suprPageLightEntering} from '../../theme/transitions';
import {ThreadReveal, threadLayout} from '../ThreadReveal';

type ThreadPageProps = {
  title: string;
  leading?: React.ReactNode;
  eyebrow?: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export const ThreadPage: React.FC<ThreadPageProps> = ({
  title,
  leading,
  eyebrow,
  description,
  action,
  children,
  scroll = true,
  style,
  testID,
}) => {
  const reduced = useReducedMotion();
  const theme = useTheme();
  const supr = useSuprTheme();

  const heading = (
    <Animated.View
      entering={reduced ? undefined : suprPageLightEntering}
      style={[styles.heading, !scroll && styles.listHeading]}>
      {leading}
      <View style={styles.headingCopy}>
        {eyebrow ? (
          <View style={styles.eyebrowRow}>
            <View
              style={[styles.filament, {backgroundColor: supr.colors.brand}]}
            />
            <Text
              style={[
                theme.typography.sectionLabel,
                {color: supr.colors.brand},
              ]}>
              {eyebrow}
            </Text>
          </View>
        ) : null}
        <Text
          accessibilityRole="header"
          style={[
            styles.headingTitle,
            {
              color: supr.colors.text,
              fontSize: supr.typography.sizes['2xl'].fontSize,
              lineHeight: supr.typography.sizes['2xl'].lineHeight,
              fontWeight: supr.typography.weights.bold,
            },
          ]}>
          {title}
        </Text>
        {description ? (
          <Text
            style={[
              styles.description,
              {
                color: supr.colors.textMuted,
                fontSize: supr.typography.sizes.sm.fontSize,
                lineHeight: supr.typography.sizes.sm.lineHeight,
              },
            ]}>
            {description}
          </Text>
        ) : null}
      </View>
      {action ? <View style={styles.headingAction}>{action}</View> : null}
    </Animated.View>
  );

  return (
    <View
      testID={testID}
      style={[styles.root, {backgroundColor: supr.colors.background}, style]}>
      {scroll ? (
        <ScrollView
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}>
          <View style={styles.inner}>
            {heading}
            <Animated.View
              layout={reduced ? undefined : threadLayout}
              style={styles.content}>
              {children}
            </Animated.View>
          </View>
        </ScrollView>
      ) : (
        <View style={styles.listInner}>
          <ScrollView
            style={styles.listHeadingViewport}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.listHeadingContent}>
            {heading}
          </ScrollView>
          <View style={styles.listBody}>{children}</View>
        </View>
      )}
    </View>
  );
};

export const ThreadSection: React.FC<{
  title?: string;
  titleVariant?: 'default' | 'compact';
  description?: string;
  trailing?: React.ReactNode;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  index?: number;
}> = ({
  title,
  titleVariant = 'default',
  description,
  trailing,
  children,
  style,
  index = 0,
}) => {
  const supr = useSuprTheme();
  const titleSize =
    titleVariant === 'compact'
      ? supr.typography.sizes.sm
      : supr.typography.sizes.lg;
  return (
    <ThreadReveal index={index} style={[styles.section, style]}>
      {title || description || trailing ? (
        <View style={styles.sectionHeading}>
          <View style={styles.sectionHeadingCopy}>
            {title ? (
              <Text
                accessibilityRole="header"
                style={{
                  color: supr.colors.text,
                  fontSize: titleSize.fontSize,
                  lineHeight: titleSize.lineHeight,
                  fontWeight: supr.typography.weights.semibold,
                }}>
                {title}
              </Text>
            ) : null}
            {description ? (
              <Text
                style={{
                  color: supr.colors.textMuted,
                  fontSize: supr.typography.sizes.sm.fontSize,
                  lineHeight: supr.typography.sizes.sm.lineHeight,
                }}>
                {description}
              </Text>
            ) : null}
          </View>
          {trailing}
        </View>
      ) : null}
      {children}
    </ThreadReveal>
  );
};

const styles = StyleSheet.create({
  root: {flex: 1},
  scrollContent: {flexGrow: 1, paddingBottom: 32},
  inner: {
    width: '100%',
    maxWidth: 880,
    alignSelf: 'center',
    paddingHorizontal: 16,
  },
  listInner: {flex: 1, width: '100%', maxWidth: 880, alignSelf: 'center'},
  listHeadingViewport: {flexGrow: 0, flexShrink: 1, maxHeight: '42%'},
  listHeadingContent: {flexGrow: 1},
  listBody: {flex: 1, minHeight: 48},
  listHeading: {marginHorizontal: 16},
  heading: {
    position: 'relative',
    overflow: 'hidden',
    paddingVertical: 12,
    paddingHorizontal: 4,
    marginBottom: 4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  headingTitle: {letterSpacing: -0.4},
  description: {maxWidth: 640},
  headingCopy: {flex: 1, minWidth: 122, gap: 4},
  headingAction: {flexShrink: 1},
  eyebrowRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  filament: {width: 16, height: 2, borderRadius: 9999},
  content: {gap: 16},
  section: {
    paddingHorizontal: 4,
    paddingVertical: 4,
    gap: 8,
  },
  sectionHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  sectionHeadingCopy: {flex: 1, minWidth: 122, gap: 4},
});
