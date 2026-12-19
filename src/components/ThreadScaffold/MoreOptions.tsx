import React, {useState} from 'react';
import {Pressable, StyleSheet, Text} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  withTiming,
} from 'react-native-reanimated';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {SUPR_FAST_MS} from '../../theme/transitions';
import {useSuprTheme} from '../SuprSurface';
import {threadLayout} from '../ThreadReveal';

export function MoreOptions({
  title,
  children,
  icon,
}: React.PropsWithChildren<{title: string; icon?: string}>) {
  const {colors} = useSuprTheme();
  const [expanded, setExpanded] = useState(false);
  const reduced = useReducedMotion();
  const arrow = useAnimatedStyle(() => {
    const angle = expanded ? '180deg' : '0deg';
    const rotation = reduced
      ? angle
      : withTiming(angle, {duration: SUPR_FAST_MS});
    return {transform: [{rotate: rotation}]};
  });
  const reveal = useAnimatedStyle(() => ({
    opacity:
      reduced || !expanded
        ? Number(expanded)
        : withTiming(1, {duration: SUPR_FAST_MS}),
  }));
  return (
    <Animated.View layout={reduced ? undefined : threadLayout}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{expanded}}
        style={({pressed}) => [
          styles.title,
          {backgroundColor: pressed ? colors.surfaceRaised : colors.surface},
        ]}
        onPress={() => setExpanded(open => !open)}>
        {icon && <Icon name={icon} size={21} color={colors.brand} />}
        <Text style={[styles.text, {color: colors.text}]}>{title}</Text>
        <Animated.View style={arrow}>
          <Icon
            name="chevron-down"
            size={20}
            color={expanded ? colors.brand : colors.textMuted}
          />
        </Animated.View>
      </Pressable>
      {/* Keep form values intact and exclude hidden controls from navigation. */}
      <Animated.View
        style={[reveal, !expanded && styles.hidden]}
        accessibilityElementsHidden={!expanded}
        importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  title: {
    minHeight: 52,
    gap: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  text: {flex: 1, fontWeight: '600', fontSize: 16},
  hidden: {display: 'none'},
});
