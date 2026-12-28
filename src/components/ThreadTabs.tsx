import React, {useState} from 'react';
import {
  View,
  Pressable,
  Text,
  TextInput,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import Animated, {useReducedMotion} from 'react-native-reanimated';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSuprTheme} from './SuprSurface';
import {threadGlass} from '../theme/threadGlass';
import {threadLayout} from './ThreadReveal';

export function ThreadTabs({
  labels,
  index,
  onChange,
}: {
  labels: string[];
  index: number;
  onChange: (i: number) => void;
}) {
  const {colors, mode, typography} = useSuprTheme();
  const glass = threadGlass[mode];
  const reduced = useReducedMotion();
  const {width, fontScale} = useWindowDimensions();
  // Leave room for each label at larger system text sizes, including split screen.
  const wrap = Math.min(width, 880) - 40 < 64 * fontScale * labels.length;
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.track,
        {
          backgroundColor: glass.fill,
          borderColor: glass.edge,
          borderTopColor: glass.shine,
        },
      ]}>
      <View style={[styles.tabs, wrap && styles.wrapped]}>
        {!wrap && index >= 0 && index < labels.length && (
          <Animated.View
            pointerEvents="none"
            layout={reduced ? undefined : threadLayout}
            style={[
              styles.selection,
              {
                start: `${(index * 100) / labels.length}%`,
                width: `${100 / labels.length}%`,
                backgroundColor: glass.selection,
                borderColor: glass.edge,
                borderTopColor: glass.shine,
              },
            ]}
          />
        )}
        {labels.map((label, i) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{selected: index === i}}
            key={label}
            onPress={() => onChange(i)}
            style={({pressed}) => [
              styles.tab,
              wrap && styles.wideTab,
              wrap && i === index && {backgroundColor: glass.selection},
              pressed && i !== index && {backgroundColor: colors.surfaceRaised},
            ]}>
            <Text
              numberOfLines={wrap ? 2 : 1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[
                styles.label,
                {
                  color: i === index ? glass.selectedText : colors.textMuted,
                  fontWeight:
                    i === index
                      ? typography.weights.semibold
                      : typography.weights.regular,
                },
              ]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function ThreadSearch({
  value,
  onChange,
  hint,
  testID,
}: {
  value: string;
  onChange: (v: string) => void;
  hint: string;
  testID?: string;
}) {
  const {colors, mode} = useSuprTheme();
  const glass = threadGlass[mode];
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.search,
        {
          backgroundColor: glass.fill,
          borderColor: focused ? colors.brand : glass.edge,
        },
      ]}>
      <Icon
        name="magnify"
        size={21}
        color={focused ? colors.brand : colors.textMuted}
      />
      <TextInput
        testID={testID}
        style={[styles.input, {color: colors.text}]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        selectionColor={colors.brand}
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={hint}
        returnKeyType="search"
        placeholder={hint}
        value={value}
        onChangeText={onChange}
        maxLength={500}
      />
      {value.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => onChange('')}
          style={styles.clear}>
          {({pressed}) => (
            <Icon
              name="close-circle"
              color={pressed ? colors.brand : colors.textMuted}
              size={20}
            />
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {borderRadius: 27, padding: 4, borderWidth: 1},
  tabs: {flexDirection: 'row'},
  wrapped: {flexWrap: 'wrap'},
  wideTab: {flexBasis: '50%'},
  selection: {
    borderWidth: 1,
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: 22,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 4,
    borderRadius: 22,
    justifyContent: 'center',
  },
  label: {textAlign: 'center', fontSize: 15},
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 24,
    borderWidth: 1,
    paddingStart: 14,
    paddingEnd: 4,
  },
  input: {flex: 1, minHeight: 48, paddingHorizontal: 8, fontSize: 16},
  clear: {
    width: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
