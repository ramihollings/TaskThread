import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {useSuprTheme} from '../components/SuprSurface';

export const WorkspaceLink: React.FC<{
  title: string;
  description: string;
  icon: string;
  onPress: () => void;
  label?: string;
  meta?: string;
  testID?: string;
}> = ({title, description, icon, onPress, label, meta, testID}) => {
  const supr = useSuprTheme();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{scale: scale.value}],
  }));

  return (
    <Animated.View style={[styles.host, animStyle]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={description}
        onPressIn={() => {
          scale.value = withSpring(0.98, supr.motion.springSnappy);
        }}
        onPressOut={() => {
          scale.value = withSpring(1, supr.motion.springSnappy);
        }}
        onPress={onPress}
        style={({pressed}) => [
          styles.card,
          {
            // Solid surface -> surfaceRaised press state (no opacity wash, per Supr UI D22)
            backgroundColor: pressed
              ? supr.colors.surfaceRaised
              : supr.colors.surface,
            borderColor: pressed ? supr.colors.brand : supr.colors.border,
            borderWidth: supr.borderWidth.thin,
            borderRadius: supr.radii.extraRounded, // 16px Supr UI Card radius
          },
        ]}>
        <View style={styles.top}>
          <View
            style={[
              styles.icon,
              {
                backgroundColor: supr.colors.surfaceRaised,
                borderColor: supr.colors.border,
                borderWidth: supr.borderWidth.thin,
                borderRadius: supr.radii.rounded,
              },
            ]}>
            <Icon name={icon} size={20} color={supr.colors.brand} />
          </View>
          {meta ? (
            <Text style={[styles.meta, {color: supr.colors.textMuted}]}>
              {meta}
            </Text>
          ) : (
            <View style={{flex: 1}} />
          )}
          <Icon
            name="arrow-top-right"
            size={18}
            color={supr.colors.textMuted}
          />
        </View>
        {label ? (
          <Text style={[styles.label, {color: supr.colors.brand}]}>
            {label}
          </Text>
        ) : null}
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
        <Text
          style={{
            color: supr.colors.textMuted,
            fontSize: supr.typography.sizes.sm.fontSize,
            lineHeight: supr.typography.sizes.sm.lineHeight,
            maxWidth: 500,
          }}>
          {description}
        </Text>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  host: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 248,
    minWidth: 0,
  },
  card: {
    padding: 16,
    gap: 8,
  },
  top: {flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4},
  icon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {flex: 1, fontSize: 12, lineHeight: 16, textAlign: 'right'},
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
});
