import React from 'react';
import {View, Pressable, Text, TextInput, StyleSheet} from 'react-native';
import {useSuprTheme} from './SuprSurface';

export function ThreadTabs({
  labels,
  index,
  onChange,
}: {
  labels: string[];
  index: number;
  onChange: (i: number) => void;
}) {
  const {colors} = useSuprTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.track, {backgroundColor: colors.surface}]}>
      {labels.map((label, i) => (
        <Pressable
          accessibilityRole="tab"
          accessibilityLabel={label}
          accessibilityState={{selected: index === i}}
          key={label}
          onPress={() => onChange(i)}
          style={[
            styles.tab,
            index === i && {backgroundColor: colors.surfaceRaised},
          ]}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            style={[
              styles.label,
              {color: i === index ? colors.brand : colors.textMuted},
            ]}>
            {label}
          </Text>
        </Pressable>
      ))}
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
  const {colors} = useSuprTheme();
  return (
    <TextInput
      testID={testID}
      style={[
        styles.input,
        {color: colors.text, backgroundColor: colors.surfaceRaised},
      ]}
      placeholderTextColor={colors.textMuted}
      autoCapitalize="none"
      autoCorrect={false}
      accessibilityLabel={hint}
      placeholder={hint}
      value={value}
      onChangeText={onChange}
      maxLength={500}
    />
  );
}
const styles = StyleSheet.create({
  track: {flexDirection: 'row', borderRadius: 28, padding: 4},
  tab: {flex: 1, minHeight: 44, borderRadius: 24, justifyContent: 'center'},
  label: {textAlign: 'center', fontWeight: '700'},
  input: {borderRadius: 24, minHeight: 48, paddingHorizontal: 16, fontSize: 16},
});
