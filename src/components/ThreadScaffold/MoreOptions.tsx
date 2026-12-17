import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSuprTheme} from '../SuprSurface';

export function MoreOptions({
  title,
  children,
}: React.PropsWithChildren<{title: string}>) {
  const {colors} = useSuprTheme();
  const [expanded, setExpanded] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{expanded}}
        style={styles.title}
        onPress={() => setExpanded(!expanded)}>
        <Text style={[styles.text, {color: colors.text}]}>{title}</Text>
        <Icon
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.textMuted}
        />
      </Pressable>
      <View
        style={!expanded && styles.hidden}
        accessibilityElementsHidden={!expanded}
        importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}>
        {children}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  title: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  text: {flex: 1, fontWeight: '600', fontSize: 16},
  hidden: {display: 'none'},
});
