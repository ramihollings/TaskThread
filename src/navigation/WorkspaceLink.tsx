import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSuprTheme} from '../components/SuprSurface';

export const WorkspaceLink: React.FC<{
  title: string;
  description: string;
  icon: string;
  onPress: () => void;
  label?: string;
  meta?: string;
  testID?: string;
  disabled?: boolean;
}> = ({title, description, icon, onPress, meta, testID, disabled = false}) => {
  const {colors, typography, spacing} = useSuprTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={[description, meta].filter(Boolean).join('. ')}
      accessibilityState={{disabled}}
      disabled={disabled}
      onPress={onPress}
      style={({pressed}) => [
        styles.row,
        {
          backgroundColor: pressed ? colors.surfaceRaised : 'transparent',
          opacity: disabled ? 0.5 : 1,
          borderBottomColor: colors.border,
          gap: spacing[3],
          paddingVertical: spacing[3],
        },
      ]}>
      <Icon name={icon} size={21} color={colors.brand} />
      <View style={styles.copy}>
        <Text
          numberOfLines={2}
          style={{
            color: colors.text,
            fontSize: typography.sizes.base.fontSize,
            fontWeight: typography.weights.semibold,
          }}>
          {title}
        </Text>
        <Text
          style={{
            color: colors.textMuted,
            fontSize: typography.sizes.sm.fontSize,
          }}>
          {[description, meta].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Icon name="chevron-right" size={18} color={colors.textMuted} />
    </Pressable>
  );
};
const styles = StyleSheet.create({
  row: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  copy: {flex: 1, gap: 3},
});
