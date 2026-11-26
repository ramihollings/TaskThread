import React from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import type {StyleProp, ViewStyle} from 'react-native';
import Animated from 'react-native-reanimated';

import {useTheme} from '../../hooks';
import {
  SuprLightSweepSvg,
  SuprThemeToggle,
  useSuprTheme,
} from '../SuprSurface';
import {
  suprGentleLayout,
  suprPageLightEntering,
  suprSectionEntering,
} from '../../theme/transitions';

type ThreadPageProps = {
  title: string;
  eyebrow?: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Supr UI Redesigned Workspace Page (`ThreadPage`)
 *
 * Applies canonical Supr UI (`SuprUi_DESIGN.md` + `ramihollings/SuprUi`):
 * - Pure black `#000000` (dark) / crisp white `#FFFFFF` (light) backgrounds
 * - Cobalt `#1456F0` optical filament + animated `SuprLightSweepSvg` header beam
 * - Dense 4pt spacing grid (`16px` horizontal padding, `12px–16px` section rhythm)
 * - Light-bloom page entrance (`200ms` `cubic-bezier(0.22, 1, 0.36, 1)`) + quick
 *   Dark/Light token swap pill (`SuprThemeToggle`).
 */
export const ThreadPage: React.FC<ThreadPageProps> = ({
  title,
  eyebrow,
  description,
  action,
  children,
  scroll = true,
  style,
  testID,
}) => {
  const theme = useTheme();
  const supr = useSuprTheme();

  const heading = (
    <Animated.View
      entering={suprPageLightEntering}
      style={[
        styles.heading,
        !scroll && styles.listHeading,
        {borderBottomColor: supr.colors.border},
      ]}>
      <SuprLightSweepSvg height={112} triggerKey={`${title}-${supr.mode}`} />
      <View style={styles.headingCopy}>
        <View style={styles.eyebrowBar}>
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
          ) : (
            <View />
          )}
          <SuprThemeToggle />
        </View>
        <Text
          accessibilityRole="header"
          style={{
            color: supr.colors.text,
            fontSize: supr.typography.sizes['2xl'].fontSize,
            lineHeight: supr.typography.sizes['2xl'].lineHeight,
            fontWeight: supr.typography.weights.bold,
            letterSpacing: -0.4,
          }}>
          {title}
        </Text>
        {description ? (
          <Text
            style={{
              color: supr.colors.textMuted,
              fontSize: supr.typography.sizes.sm.fontSize,
              lineHeight: supr.typography.sizes.sm.lineHeight,
              maxWidth: 640,
            }}>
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
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}>
          <View style={styles.inner}>
            {heading}
            <Animated.View layout={suprGentleLayout} style={styles.content}>
              {children}
            </Animated.View>
          </View>
        </ScrollView>
      ) : (
        <View style={styles.listInner}>
          <ScrollView
            style={styles.listHeadingViewport}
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
  description?: string;
  trailing?: React.ReactNode;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  index?: number;
}> = ({title, description, trailing, children, style, index = 0}) => {
  const supr = useSuprTheme();
  return (
    <Animated.View
      entering={suprSectionEntering(index)}
      layout={suprGentleLayout}
      style={[
        styles.section,
        {
          backgroundColor: supr.colors.surface,
          borderColor: supr.colors.border,
          borderRadius: supr.radii.extraRounded, // 16px Supr UI Card radius
          borderWidth: supr.borderWidth.thin, // 1px hairline
        },
        style,
      ]}>
      {title || description || trailing ? (
        <View style={styles.sectionHeading}>
          <View style={styles.sectionHeadingCopy}>
            {title ? (
              <Text
                accessibilityRole="header"
                style={{
                  color: supr.colors.text,
                  fontSize: supr.typography.sizes.lg.fontSize,
                  lineHeight: supr.typography.sizes.lg.lineHeight,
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
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  root: {flex: 1},
  scrollContent: {flexGrow: 1, paddingBottom: 32},
  inner: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    paddingHorizontal: 16,
  },
  listInner: {flex: 1, width: '100%', maxWidth: 1120, alignSelf: 'center'},
  listHeadingViewport: {flexGrow: 0, flexShrink: 1, maxHeight: '42%'},
  listHeadingContent: {flexGrow: 1},
  listBody: {flex: 1, minHeight: 48},
  listHeading: {marginHorizontal: 16},
  heading: {
    position: 'relative',
    overflow: 'hidden',
    paddingTop: 20,
    paddingBottom: 20,
    paddingHorizontal: 4,
    marginBottom: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 16,
  },
  headingCopy: {flex: 1, minWidth: 160, gap: 6},
  headingAction: {flexShrink: 1},
  eyebrowBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  eyebrowRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  filament: {width: 16, height: 2, borderRadius: 9999},
  content: {gap: 12},
  section: {
    padding: 16,
    gap: 12,
  },
  sectionHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  sectionHeadingCopy: {flex: 1, minWidth: 160, gap: 4},
});
