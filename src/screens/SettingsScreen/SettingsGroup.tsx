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
  hidden?: boolean;
  testID?: string;
  onToggle?: () => void;
  children: React.ReactNode;
}> = ({title, keywords, query, hidden, testID, onToggle, children}) => {
  const [expanded, setExpanded] = useState(false);
  const [collapsedSearch, setCollapsedSearch] = useState<string | null>(null);
  const [hasOpened, setHasOpened] = useState(false);
  const theme = useTheme();
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches =
    (!hidden || terms.length > 0) &&
    terms.every(term => `${title} ${keywords}`.toLowerCase().includes(term));
  const open = matches && (terms.length ? collapsedSearch !== query : expanded);
  const groupId = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  useEffect(() => {
    if (open) {
      setHasOpened(true);
    }
  }, [open]);
  useEffect(() => {
    setCollapsedSearch(null);
  }, [query]);
  const handleToggle = () => {
    onToggle?.();
    if (terms.length) {
      setCollapsedSearch(open ? query : null);
    } else {
      setExpanded(!expanded);
    }
  };
  return (
    <View
      style={!matches && styles.hidden}
      accessibilityElementsHidden={!matches}
      importantForAccessibility={matches ? 'auto' : 'no-hide-descendants'}>
      <ThreadSection style={styles.section}>
        <View testID={testID}>
          <View style={styles.heading}>
            <Pressable
              accessible={false}
              style={styles.copy}
              onPress={handleToggle}>
              <Icon
                source={icons[groupId] ?? 'tune-variant'}
                size={21}
                color={theme.colors.primary}
              />
              <Text
                style={styles.title}
                accessibilityRole="header"
                variant="titleMedium">
                {title}
              </Text>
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
                source={open ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={theme.colors.textSecondary}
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
const icons: Record<string, string> = {
  'on-device-workspace': 'cellphone-lock',
  'assistant-memory': 'bookmark-outline',
  'ai-providers': 'key-outline',
  app: 'palette-outline',
  'connected-apps': 'apps',
  'mcp-servers': 'server-network',
  'internet-search': 'web',
};
const styles = StyleSheet.create({
  section: {paddingVertical: 0},
  heading: {flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 44},
  copy: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {flex: 1},
  toggle: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  content: {paddingTop: 16},
  hidden: {display: 'none'},
});
