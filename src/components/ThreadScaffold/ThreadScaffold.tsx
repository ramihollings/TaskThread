import React from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import type {StyleProp, ViewStyle} from 'react-native';

import {useTheme} from '../../hooks';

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

/** Shared composition for the personal workspace, including list-owned pages. */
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
  const heading = (
    <View style={[styles.heading, !scroll && styles.listHeading]}>
      <View style={styles.headingCopy}>
        {eyebrow ? (
          <View style={styles.eyebrowRow}>
            <View
              style={[
                styles.filament,
                {backgroundColor: theme.colors.champagne},
              ]}
            />
            <Text
              style={[
                theme.typography.sectionLabel,
                {color: theme.colors.champagne},
              ]}>
              {eyebrow}
            </Text>
          </View>
        ) : null}
        <Text
          accessibilityRole="header"
          style={[
            theme.typography.headlineH1,
            styles.title,
            {color: theme.colors.onBackground},
          ]}>
          {title}
        </Text>
        {description ? (
          <Text
            style={[
              theme.typography.bodyM,
              styles.description,
              {color: theme.colors.textSecondary},
            ]}>
            {description}
          </Text>
        ) : null}
      </View>
      {action ? <View style={styles.headingAction}>{action}</View> : null}
    </View>
  );
  return (
    <View
      testID={testID}
      style={[styles.root, {backgroundColor: theme.colors.background}, style]}>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}>
          <View style={styles.inner}>
            {heading}
            <View style={styles.content}>{children}</View>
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
}> = ({title, description, trailing, children, style}) => {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.section,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.dividerChampagne,
        },
        style,
      ]}>
      {title || description || trailing ? (
        <View style={styles.sectionHeading}>
          <View style={styles.headingCopy}>
            {title ? (
              <Text
                accessibilityRole="header"
                style={[
                  theme.typography.titleM,
                  {color: theme.colors.onSurface},
                ]}>
                {title}
              </Text>
            ) : null}
            {description ? (
              <Text
                style={[
                  theme.typography.bodyS,
                  {color: theme.colors.textSecondary},
                ]}>
                {description}
              </Text>
            ) : null}
          </View>
          {trailing}
        </View>
      ) : null}
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {flex: 1},
  scrollContent: {flexGrow: 1, paddingBottom: 32},
  inner: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  listInner: {flex: 1, width: '100%', maxWidth: 1120, alignSelf: 'center'},
  // Heading and actual list are siblings: large type or landscape cannot
  // consume the list's viewport, and no VirtualizedList is nested in a scroller.
  listHeadingViewport: {flexGrow: 0, flexShrink: 1, maxHeight: '42%'},
  listHeadingContent: {flexGrow: 1},
  listBody: {flex: 1, minHeight: 48},
  listHeading: {marginHorizontal: 20},
  heading: {
    paddingTop: 24,
    paddingBottom: 24,
    paddingHorizontal: 4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 16,
  },
  headingCopy: {flex: 1, minWidth: 160, gap: 8},
  headingAction: {flexShrink: 1},
  eyebrowRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  filament: {width: 18, height: 1},
  title: {fontSize: 32, lineHeight: 40},
  description: {maxWidth: 640},
  content: {gap: 18},
  section: {
    padding: 20,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 16,
  },
  sectionHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
});
