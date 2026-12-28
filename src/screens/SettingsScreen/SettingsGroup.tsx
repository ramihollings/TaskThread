import React, {useEffect, useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {Icon, Text} from 'react-native-paper';
import {useSuprTheme} from '../../components/SuprSurface';
import {threadGlass} from '../../theme/threadGlass';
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
  const {colors, mode} = useSuprTheme();
  const glass = threadGlass[mode];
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
          <View
            style={[
              styles.heading,
              open && {backgroundColor: glass.selection},
            ]}>
            <Pressable
              accessible={false}
              onPress={handleToggle}
              style={({pressed}) => [
                styles.copy,
                pressed && {backgroundColor: glass.selection},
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
                <Icon
                  source={icons[groupId] ?? 'tune-variant'}
                  size={21}
                  color={colors.brand}
                />
              </View>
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
              style={({pressed}) => [
                styles.toggle,
                pressed && {backgroundColor: glass.selection},
              ]}
              onPress={handleToggle}>
              <Icon
                source={open ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={open ? colors.brand : colors.textMuted}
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
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    borderRadius: 20,
  },
  copy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 8,
    paddingVertical: 10,
    borderRadius: 20,
  },
  icon: {
    width: 40,
    height: 40,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {flex: 1},
  toggle: {
    width: 48,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  content: {paddingTop: 16},
  hidden: {display: 'none'},
});
