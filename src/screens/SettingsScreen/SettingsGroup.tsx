import React, {useEffect, useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {Icon, Text} from 'react-native-paper';
import {useTheme} from '../../hooks';
import {ThreadSection} from '../../components/ThreadScaffold';

/** Search opens matching groups; once opened, form drafts survive folding/filtering. */
export const SettingsGroup: React.FC<{
  title: string;
  keywords: string;
  query: string;
  testID?: string;
  onToggle?: () => void;
  children: React.ReactNode;
}> = ({title, keywords, query, testID, onToggle, children}) => {
  const [expanded, setExpanded] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const theme = useTheme();
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = terms.every(term =>
    `${title} ${keywords}`.toLowerCase().includes(term),
  );
  const open = matches && (expanded || terms.length > 0);
  const groupId = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  useEffect(() => {
    if (open) {
      setHasOpened(true);
    }
  }, [open]);
  const handleToggle = () => {
    onToggle?.();
    setExpanded(!expanded);
  };
  return (
    <View
      style={!matches && styles.hidden}
      accessibilityElementsHidden={!matches}
      importantForAccessibility={matches ? 'auto' : 'no-hide-descendants'}>
      <ThreadSection>
        <View testID={testID}>
          <View style={styles.heading}>
            <Pressable
              accessible={false}
              style={styles.copy}
              onPress={handleToggle}>
              <Text accessibilityRole="header" variant="titleMedium">
                {title}
              </Text>
              {!open ? (
                <Text style={{color: theme.colors.textSecondary}}>
                  Tap to configure
                </Text>
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{expanded: open}}
              accessibilityLabel={title}
              testID={`settings-group-${groupId}`}
              hitSlop={12}
              style={styles.toggle}
              onPress={handleToggle}>
              <Icon
                source={open ? 'minus' : 'plus'}
                size={20}
                color={theme.colors.champagne}
              />
            </Pressable>
          </View>
          {open || hasOpened ? (
            <View
              testID={`settings-content-${groupId}`}
              style={[styles.content, !open && styles.hidden]}
              accessibilityElementsHidden={!open}
              importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
              {children}
            </View>
          ) : null}
        </View>
      </ThreadSection>
    </View>
  );
};
const styles = StyleSheet.create({
  heading: {flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 44},
  copy: {flex: 1, gap: 4},
  toggle: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  content: {paddingTop: 16},
  hidden: {display: 'none'},
});
