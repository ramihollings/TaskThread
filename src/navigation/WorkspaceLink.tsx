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
}> = ({title, description, icon, onPress, meta, testID}) => {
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
        style={({pressed}) => ({
          padding: supr.spacing[3],
          gap: supr.spacing[2],
          backgroundColor: pressed
            ? supr.colors.surfaceRaised
            : supr.colors.surface,
          borderColor: pressed ? supr.colors.brand : supr.colors.border,
          borderWidth: supr.borderWidth.thin,
          borderRadius: supr.radii.extraRounded,
        })}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: supr.spacing[2],
          }}>
          <View
            style={{
              width: supr.spacing[8],
              height: supr.spacing[8],
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: supr.colors.surfaceRaised,
              borderColor: supr.colors.border,
              borderWidth: supr.borderWidth.thin,
              borderRadius: supr.radii.rounded,
            }}>
            <Icon name={icon} size={18} color={supr.colors.brand} />
          </View>
          {meta ? (
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                color: supr.colors.textMuted,
                fontSize: supr.typography.sizes.xs.fontSize,
                lineHeight: supr.typography.sizes.xs.lineHeight,
                textAlign: 'right',
              }}>
              {meta}
            </Text>
          ) : (
            <Icon
              name="chevron-right"
              size={16}
              color={supr.colors.textMuted}
            />
          )}
        </View>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={{
            color: supr.colors.text,
            fontSize: supr.typography.sizes.base.fontSize,
            lineHeight: supr.typography.sizes.base.lineHeight,
            fontWeight: supr.typography.weights.semibold,
          }}>
          {title}
        </Text>
        <Text
          numberOfLines={2}
          style={{
            color: supr.colors.textMuted,
            fontSize: supr.typography.sizes.xs.fontSize,
            lineHeight: supr.typography.sizes.xs.lineHeight,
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
    flexBasis: 156,
    minWidth: 148,
  },
});
