import React from 'react';
import {
  I18nManager,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {threadGlass} from '../theme/threadGlass';
import {useSuprTheme} from '../components/SuprSurface';

export const WorkspaceLink: React.FC<{
  title: string;
  description: string;
  icon: string;
  thumbnail?: string;
  onPress: () => void;
  label?: string;
  meta?: string;
  testID?: string;
  disabled?: boolean;
}> = ({
  title,
  description,
  icon,
  thumbnail,
  onPress,
  meta,
  testID,
  disabled = false,
}) => {
  const {colors, typography, mode} = useSuprTheme();
  const glass = threadGlass[mode];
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
        pressed && {backgroundColor: glass.selection},
        disabled && styles.dim,
      ]}>
      <View
        style={[
          styles.icon,
          {
            backgroundColor: glass.fill,
            borderColor: glass.edge,
            borderTopColor: glass.shine,
          },
        ]}>
        {thumbnail?.startsWith('file:///') ? (
          <Image
            source={{uri: thumbnail}}
            resizeMethod="resize"
            style={styles.thumb}
          />
        ) : (
          <Icon
            name={icon}
            size={21}
            color={disabled ? colors.textMuted : colors.brand}
          />
        )}
      </View>
      <View style={styles.copy}>
        <Text
          numberOfLines={2}
          style={{
            color: disabled ? colors.textMuted : colors.text,
            ...typography.sizes.base,
            fontWeight: typography.weights.medium,
          }}>
          {title}
        </Text>
        {!!(description || meta) && (
          <Text style={{color: colors.textMuted, ...typography.sizes.sm}}>
            {[description, meta].filter(Boolean).join(' · ')}
          </Text>
        )}
      </View>
      {!disabled && (
        <Icon
          name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'}
          size={19}
          color={colors.textMuted}
        />
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    borderRadius: 15,
    gap: 12,
    paddingHorizontal: 6,
    paddingVertical: 9,
  },
  dim: {opacity: 0.65},
  thumb: {width: 40, height: 40, borderRadius: 15},
  icon: {
    width: 40,
    height: 40,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {flex: 1, gap: 3},
});
