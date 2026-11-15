import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useTheme} from '../hooks';

export const WorkspaceLink: React.FC<{
  title: string;
  description: string;
  icon: string;
  onPress: () => void;
  label?: string;
  meta?: string;
  testID?: string;
}> = ({title, description, icon, onPress, label, meta, testID}) => {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={description}
      onPress={onPress}
      style={({pressed}) => [
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.outlineVariant,
          opacity: pressed ? 0.75 : 1,
        },
      ]}>
      <View style={styles.top}>
        <View
          style={[
            styles.icon,
            {backgroundColor: theme.colors.secondaryContainer},
          ]}>
          <Icon
            name={icon}
            size={24}
            color={theme.colors.onSecondaryContainer}
          />
        </View>
        {meta ? (
          <Text style={[styles.meta, {color: theme.colors.onSurfaceVariant}]}>
            {meta}
          </Text>
        ) : null}
        <Icon
          name="arrow-top-right"
          size={21}
          color={theme.colors.onSurfaceVariant}
        />
      </View>
      {label ? (
        <Text style={[styles.label, {color: theme.colors.primary}]}>
          {label}
        </Text>
      ) : null}
      <Text
        accessibilityRole="header"
        style={[styles.title, {color: theme.colors.onSurface}]}>
        {title}
      </Text>
      <Text
        style={[styles.description, {color: theme.colors.onSurfaceVariant}]}>
        {description}
      </Text>
    </Pressable>
  );
};
const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 260,
    minWidth: 0,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 24,
    padding: 22,
    gap: 10,
  },
  top: {flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14},
  icon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {flex: 1, fontSize: 12, lineHeight: 18, textAlign: 'right'},
  label: {fontSize: 11, lineHeight: 16, fontWeight: '600', letterSpacing: 0.5},
  title: {fontSize: 23, lineHeight: 30, fontWeight: '500'},
  description: {fontSize: 15, lineHeight: 23, maxWidth: 500},
});
