import React, {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {ThreadAvatar} from '../components/ThreadAvatar';
import {ThreadPage, ThreadSection} from '../components/ThreadScaffold';
import {ThreadSearch} from '../components/ThreadTabs';
import {threadGlass} from '../theme/threadGlass';
import {useSuprTheme} from '../components/SuprSurface';
import {getWorkspaceDestinations} from '../navigation/destinations';
import {WorkspaceLink} from '../navigation/WorkspaceLink';
import {ROUTES} from '../utils/navigationConstants';

type Tool = {
  route: string;
  title: string;
  icon: string;
  description: string;
  keywords?: string;
  section?: string;
};

// Browse only tools without a home elsewhere. Explicit search can still
// locate a feature without duplicating its editor or its state.
const groups: [string, Tool[]][] = [
  [
    'Preferences',
    [
      {
        title: 'Settings',
        icon: 'cog-outline',
        description: 'Assistant, accounts, privacy and help',
        route: ROUTES.SETTINGS,
        keywords: 'privacy appearance theme',
      },
    ],
  ],
  [
    'Assistant',
    [
      {
        title: 'Skills',
        icon: 'slash-forward',
        description: 'Reusable instructions for chat',
        route: ROUTES.SKILLS,
      },
      {
        title: 'Assistant styles',
        icon: 'creation',
        description: 'Choose how Task Thread responds',
        route: ROUTES.PALS,
      },
      {
        title: 'Benchmarks',
        icon: 'speedometer',
        description: 'Compare performance on this device',
        route: ROUTES.BENCHMARK,
      },
    ],
  ],
  [
    'Personal tools',
    getWorkspaceDestinations(__PHONE_AGENT__).filter(
      t => t.route !== ROUTES.PROJECTS && t.route !== ROUTES.SPACES,
    ),
  ],
];

const locations: Tool[] = [
  {
    title: 'Reading inbox',
    icon: 'inbox-outline',
    description: 'Inbox · Reading',
    route: ROUTES.ACTIVITY,
    section: 'inbox',
    keywords:
      'rss feeds atom email login sign in mailbox newsletters sources public web articles PDF',
  },
  {
    title: 'Connections',
    icon: 'connection',
    description: 'Add · Connections',
    route: ROUTES.ACTIVITY,
    section: 'connections',
    keywords: 'composio mcp',
  },
  {
    title: 'Ideas',
    icon: 'lightbulb-outline',
    description: 'Inbox · Ideas',
    route: ROUTES.ACTIVITY,
    section: 'ideas',
    keywords: 'suggestions matches',
  },
  {
    title: 'Today',
    icon: 'calendar-today',
    description: 'Inbox · Today',
    route: ROUTES.ACTIVITY,
    section: 'today',
    keywords: 'approvals',
  },
  {
    title: 'Notebook',
    icon: 'notebook-outline',
    description: 'Library · Notebook',
    route: ROUTES.WORKSPACE,
    section: 'notebook',
    keywords: 'notes knots threads tags',
  },
  {
    title: 'Files',
    icon: 'file-outline',
    description: 'Library · Files',
    route: ROUTES.WORKSPACE,
    section: 'files',
    keywords: 'documents spaces',
  },
  {
    title: 'Media',
    icon: 'image-outline',
    description: 'Library · Media',
    route: ROUTES.WORKSPACE,
    section: 'media',
    keywords: 'images recordings',
  },
  {
    title: 'Projects',
    icon: 'folder-outline',
    description: 'Library · Projects',
    route: ROUTES.WORKSPACE,
    section: 'overview',
    keywords: 'tasks agreements',
  },
  {
    title: 'Personalize avatar',
    icon: 'orbit',
    description: 'Home · Tap the avatar',
    route: ROUTES.THREAD,
    section: 'avatar',
  },
  {
    title: 'Dots',
    icon: 'dots-hexagon',
    description: 'Home · More capture options',
    route: ROUTES.THREAD,
    section: 'dots',
  },
  {
    title: 'Capture',
    icon: 'microphone-outline',
    description: 'Add · Voice',
    route: ROUTES.CAPTURE,
    keywords: 'record transcribe voice conversation',
  },
  {
    title: 'Assistant settings',
    icon: 'tune-variant',
    description: 'Settings · Assistant settings',
    route: ROUTES.MODELS,
    keywords:
      'models hugging face downloads cloud openai xai gemini anthropic api keys providers',
  },
  {
    title: 'Account & sync',
    icon: 'cloud-sync-outline',
    description: 'Settings · Account & sync',
    route: ROUTES.LIBRARY,
    section: 'account',
    keywords: 'firebase cloud sharing',
  },
  {
    title: 'Help & knowledge base',
    icon: 'help-circle-outline',
    description: 'Settings · Help',
    route: ROUTES.KNOWLEDGE_BASE,
  },
  {
    title: 'About Task Thread',
    icon: 'information-outline',
    description: 'Settings · About',
    route: ROUTES.APP_INFO,
    keywords: 'version',
  },
];

export function ExploreScreen() {
  const navigation = useNavigation<any>();
  const {colors, mode} = useSuprTheme();
  const glass = threadGlass[mode];
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const words = term.split(/\s+/);
  const sections: [string, Tool[]][] = term
    ? [...groups, ['Other locations', locations]]
    : groups;
  const results = sections
    .map(([title, rows]) => ({
      title,
      rows: rows.filter(tool => {
        const index = [title, tool.title, tool.description, tool.keywords]
          .join(' ')
          .toLowerCase();
        return words.every(w => index.includes(w));
      }),
    }))
    .filter(g => g.rows.length);
  return (
    <ThreadPage
      tabRoute={ROUTES.EXPLORE}
      title="More"
      testID="explore-screen"
      leading={<ThreadAvatar live size={44} paused />}>
      <ThreadSearch
        value={query}
        onChange={setQuery}
        hint="Find a feature or setting"
      />
      {results.map(({title, rows}) => {
        const list = (
          <View
            style={[
              styles.group,
              {
                backgroundColor: glass.fill,
                borderColor: glass.edge,
                borderTopColor: glass.shine,
              },
            ]}>
            {rows.map(item => (
              <WorkspaceLink
                key={item.title}
                title={item.title}
                description={item.description}
                icon={item.icon}
                onPress={() => {
                  if (item.section)
                    navigation.navigate(item.route, {section: item.section});
                  else navigation.navigate(item.route);
                }}
              />
            ))}
          </View>
        );
        return title === 'Preferences' ? (
          <React.Fragment key={title}>{list}</React.Fragment>
        ) : (
          <ThreadSection key={title} title={title} style={styles.section}>
            {list}
          </ThreadSection>
        );
      })}
      {!results.length && (
        <Text
          accessibilityLiveRegion="polite"
          style={{color: colors.textMuted}}>
          No matches. Try “notes”, “mail” or “sync”.
        </Text>
      )}
    </ThreadPage>
  );
}
const styles = StyleSheet.create({
  section: {paddingHorizontal: 0, paddingVertical: 0},
  group: {padding: 6, borderRadius: 20, borderWidth: 1},
});
